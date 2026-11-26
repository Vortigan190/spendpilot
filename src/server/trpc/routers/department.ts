import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { syncBudgetAlerts } from "@/server/budgets/status";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { adminProcedure, protectedProcedure, router, type Context } from "../trpc";

const name = z.string().trim().min(1).max(60);
type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

/** Department names are unique per workspace, ignoring case. */
async function assertFree(ctx: Ctx, wanted: string, selfId?: string) {
  const clash = await ctx.db.department.findFirst({
    where: { organizationId: ctx.orgId, name: { equals: wanted, mode: "insensitive" }, ...(selfId && { id: { not: selfId } }) },
    select: { name: true },
  });
  if (clash) throw new TRPCError({ code: "CONFLICT", message: msgIn(ctx.locale, "departmentExists", { name: clash.name }) });
}

async function findOwn(ctx: Ctx, id: string) {
  const row = await ctx.db.department.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "departmentNotFound") });
  return row;
}

export const departmentRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const [rows, counts] = await Promise.all([
      ctx.db.department.findMany({
        where: { organizationId: ctx.orgId },
        orderBy: { name: "asc" },
        include: { _count: { select: { budgets: true } } },
      }),
      ctx.db.expense.groupBy({
        by: ["departmentId"],
        where: { organizationId: ctx.orgId, deletedAt: null, departmentId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    return rows.map((d) => ({
      id: d.id,
      name: d.name,
      expenses: counts.find((c) => c.departmentId === d.id)?._count._all ?? 0,
      budgets: d._count.budgets,
    }));
  }),

  create: adminProcedure.input(z.object({ name })).mutation(async ({ ctx, input }) => {
    await assertFree(ctx, input.name);
    const row = await ctx.db.department.create({ data: { organizationId: ctx.orgId, name: input.name } });
    await audit(ctx.orgId, ctx.member.id, "department.created", "department", row.id, { name: row.name });
    return row;
  }),

  rename: adminProcedure.input(z.object({ id: z.string().cuid(), name })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await assertFree(ctx, input.name, before.id);
    const row = await ctx.db.department.update({ where: { id: before.id }, data: { name: input.name } });
    await audit(ctx.orgId, ctx.member.id, "department.renamed", "department", row.id, { from: before.name, to: row.name });
    return row;
  }),

  /** Its expenses stay, without a department; its budgets go with it. */
  remove: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await ctx.db.department.delete({ where: { id: before.id } });
    await audit(ctx.orgId, ctx.member.id, "department.deleted", "department", before.id, { name: before.name });
    await syncBudgetAlerts(ctx.orgId); // its budgets went with it
    return { id: before.id };
  }),
});
