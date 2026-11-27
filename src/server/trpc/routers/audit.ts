import { z } from "zod";
import { AUDIT_AREAS, EXPORT_MAX } from "@/lib/audit";
import { listEntries } from "@/server/audit/log";
import { adminProcedure, router } from "../trpc";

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
    .query(({ ctx, input }) => listEntries(ctx.db, ctx.orgId, input, { cursor: input.cursor ?? undefined, take: input.limit })),

  export: adminProcedure.input(filters).query(async ({ ctx, input }) => {
    const { entries, nextCursor } = await listEntries(ctx.db, ctx.orgId, input, { take: EXPORT_MAX });
    return { entries, truncated: nextCursor !== null };
  }),
});
