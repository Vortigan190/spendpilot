import { z } from "zod";
import { AUDIT_AREAS, EXPORT_MAX } from "@/lib/audit";
import { hasFeature, PLAN_LIMITS } from "@/lib/plans";
import type { AuditFilters } from "@/server/audit/entry";
import { listEntries } from "@/server/audit/log";
import { assertFeature } from "@/server/billing/entitlements";
import { adminProcedure, protectedProcedure, router, type Context } from "../trpc";

/** Records with a detail panel that shows their history. */
const DETAIL_ENTITIES = ["expense", "invoice", "purchaseRequest"] as const;

type Ctx = Context & { member: NonNullable<Context["member"]> };

/**
 * The plan decides how far back the log reaches (spec: auditLogDays, 90 on
 * Starter, 365 on Pro). Older entries stay stored, so upgrading shows them.
 */
function withinPlan(ctx: Ctx, f: AuditFilters): AuditFilters {
  const plan = ctx.member.organization.plan;
  assertFeature(plan, "auditLog", ctx.locale);
  const oldest = new Date(Date.now() - PLAN_LIMITS[plan].auditLogDays * 86_400_000);
  return { ...f, from: f.from && f.from > oldest ? f.from : oldest };
}

const filters = z.object({
  actor: z.string().trim().max(40).optional(),
  area: z.enum(AUDIT_AREAS).optional(),
  from: z.date().optional(),
  to: z.date().optional(),
});

/**
 * The activity log: read-only, admins and the owner only (spec: "Admins view
 * audit logs"). There is deliberately no way to edit or delete an entry.
 */
export const auditRouter = router({
  list: adminProcedure
    .input(filters.extend({ cursor: z.string().cuid().nullish(), limit: z.number().int().min(1).max(100).default(50) }))
    .query(({ ctx, input }) => listEntries(ctx.db, ctx.orgId, withinPlan(ctx, input), { cursor: input.cursor ?? undefined, take: input.limit })),

  /**
   * The history of one record, for its detail panel. Anyone who can see the
   * record can see what happened to it; the plan sets how far back it goes,
   * and without the activity log the panel says so instead.
   */
  forEntity: protectedProcedure
    .input(z.object({ entityType: z.enum(DETAIL_ENTITIES), entityId: z.string().cuid() }))
    .query(async ({ ctx, input }) => {
      const plan = ctx.member.organization.plan;
      if (!hasFeature(plan, "auditLog")) return { available: false as const, entries: [] };
      const from = new Date(Date.now() - PLAN_LIMITS[plan].auditLogDays * 86_400_000);
      const { entries } = await listEntries(ctx.db, ctx.orgId, { entity: { type: input.entityType, id: input.entityId }, from }, { take: 50 });
      return { available: true as const, entries };
    }),

  export: adminProcedure.input(filters).query(async ({ ctx, input }) => {
    const { entries, nextCursor } = await listEntries(ctx.db, ctx.orgId, withinPlan(ctx, input), { take: EXPORT_MAX });
    return { entries, truncated: nextCursor !== null };
  }),
});
