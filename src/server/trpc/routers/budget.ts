import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { PLAN_LIMITS } from "@/lib/plans";
import { BUDGET_PERIODS, BUDGET_SCOPES, canAddBudget } from "@/server/budgets/rules";
import { budgetStatuses, syncBudgetAlerts } from "@/server/budgets/status";
import { EXPENSE_CATEGORIES } from "@/server/expenses/rules";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { managerProcedure, protectedProcedure, router, type Context } from "../trpc";

const fields = z
  .object({
    name: z.string().trim().min(1).max(80),
    scope: z.enum(BUDGET_SCOPES),
    category: z.enum(EXPENSE_CATEGORIES).nullable().optional(),
    departmentId: z.string().cuid().nullable().optional(),
    period: z.enum(BUDGET_PERIODS),
    amount: z.number().positive().max(1_000_000_000),
    currency: z.string().regex(/^[A-Z]{3}$/),
    warnAt: z.number().int().min(10).max(100),
    notes: z
      .string()
      .trim()
      .max(1000)
      .nullable()
      .optional()
      .transform((v) => v || null),
  })
  // A category budget needs its category, a department budget its department.
  .refine((b) => b.scope !== "CATEGORY" || !!b.category, { path: ["category"] })
  .refine((b) => b.scope !== "DEPARTMENT" || !!b.departmentId, { path: ["departmentId"] });

type Fields = z.infer<typeof fields>;
type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

/** Only the target that goes with the scope is kept. */
async function toData(ctx: Ctx, f: Fields) {
  if (f.scope === "DEPARTMENT") {
    const d = await ctx.db.department.findFirst({ where: { id: f.departmentId!, organizationId: ctx.orgId }, select: { id: true } });
    if (!d) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "departmentNotFound") });
  }
  return {
    ...f,
    category: f.scope === "CATEGORY" ? f.category! : null,
    departmentId: f.scope === "DEPARTMENT" ? f.departmentId! : null,
  };
}

async function findOwn(ctx: Ctx, id: string) {
  const row = await ctx.db.budget.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "budgetNotFound") });
  return row;
}

export const budgetRouter = router({
  /** Every budget with its progress in the current period, and the plan allowance. */
  list: protectedProcedure.query(async ({ ctx }) => {
    const statuses = await budgetStatuses(ctx.orgId);
    const limit = PLAN_LIMITS[ctx.member.organization.plan].budgets;
    return {
      usage: { count: statuses.length, limit: Number.isFinite(limit) ? limit : null },
      budgets: statuses.map(({ budget: b, progress: p }) => ({
        id: b.id,
        name: b.name,
        scope: b.scope,
        category: b.category,
        departmentId: b.departmentId,
        departmentName: b.departmentName,
        period: b.period,
        amount: b.amount,
        currency: b.currency,
        warnAt: b.warnAt,
        notes: b.notes,
        progress: p,
      })),
    };
  }),

  create: managerProcedure.input(fields).mutation(async ({ ctx, input }) => {
    const count = await ctx.db.budget.count({ where: { organizationId: ctx.orgId } });
    const limit = PLAN_LIMITS[ctx.member.organization.plan].budgets;
    if (!canAddBudget(count, limit)) {
      throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "budgetLimit", { limit }) });
    }
    const row = await ctx.db.budget.create({
      data: { ...(await toData(ctx, input)), organizationId: ctx.orgId, createdById: ctx.member.id },
    });
    await audit(ctx.orgId, ctx.member.id, "budget.created", "budget", row.id, { name: row.name, amount: Number(row.amount) });
    await syncBudgetAlerts(ctx.orgId);
    return { id: row.id };
  }),

  update: managerProcedure.input(fields.and(z.object({ id: z.string().cuid() }))).mutation(async ({ ctx, input }) => {
    const { id, ...rest } = input;
    const before = await findOwn(ctx, id);
    const row = await ctx.db.budget.update({ where: { id: before.id }, data: await toData(ctx, rest) });
    await audit(ctx.orgId, ctx.member.id, "budget.updated", "budget", row.id, {
      name: row.name,
      amount: Number(row.amount),
      from: Number(before.amount),
    });
    await syncBudgetAlerts(ctx.orgId);
    return { id: row.id };
  }),

  remove: managerProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await ctx.db.budget.delete({ where: { id: before.id } });
    await audit(ctx.orgId, ctx.member.id, "budget.deleted", "budget", before.id, { name: before.name });
    await syncBudgetAlerts(ctx.orgId); // resolves its open alerts
    return { id: before.id };
  }),
});
