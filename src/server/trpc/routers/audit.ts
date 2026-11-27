import { z } from "zod";
import { AUDIT_AREAS, EXPORT_MAX } from "@/lib/audit";
import { PLAN_LIMITS } from "@/lib/plans";
import type { AuditFilters } from "@/server/audit/entry";
import { listEntries } from "@/server/audit/log";
import { assertFeature } from "@/server/billing/entitlements";
import { adminProcedure, router, type Context } from "../trpc";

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

  export: adminProcedure.input(filters).query(async ({ ctx, input }) => {
    const { entries, nextCursor } = await listEntries(ctx.db, ctx.orgId, withinPlan(ctx, input), { take: EXPORT_MAX });
    return { entries, truncated: nextCursor !== null };
  }),
});
