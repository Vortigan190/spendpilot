import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { msgIn } from "@/server/lib/server-messages";
import { round2 } from "@/server/services/spend";
import { audit } from "@/server/services/subscriptions";
import { managerProcedure, protectedProcedure, router, type Context } from "../trpc";

const name = z.string().trim().min(1).max(80);
const client = z
  .string()
  .trim()
  .max(80)
  .nullish()
  .transform((v) => v || null);
type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

/** Project names are unique per workspace, ignoring case. */
async function assertFree(ctx: Ctx, wanted: string, selfId?: string) {
  const clash = await ctx.db.project.findFirst({
    where: { organizationId: ctx.orgId, name: { equals: wanted, mode: "insensitive" }, ...(selfId && { id: { not: selfId } }) },
    select: { name: true },
  });
  if (clash) throw new TRPCError({ code: "CONFLICT", message: msgIn(ctx.locale, "projectExists", { name: clash.name }) });
}

async function findOwn(ctx: Ctx, id: string) {
  const row = await ctx.db.project.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "projectNotFound") });
  return row;
}

/**
 * Projects and clients that expenses are booked to. Whoever runs the spending
 * (managers and up) sets them up; everyone sees them and their totals.
 */
export const projectRouter = router({
  /** With what each one has cost so far, per currency (currencies are never added together). */
  list: protectedProcedure.query(async ({ ctx }) => {
    const [rows, sums] = await Promise.all([
      ctx.db.project.findMany({ where: { organizationId: ctx.orgId }, orderBy: [{ closedAt: { sort: "asc", nulls: "first" } }, { name: "asc" }] }),
      ctx.db.expense.groupBy({
        by: ["projectId", "currency"],
        where: { organizationId: ctx.orgId, deletedAt: null, status: { not: "CANCELLED" }, projectId: { not: null } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);
    return rows.map((p) => {
      const mine = sums.filter((s) => s.projectId === p.id);
      return {
        id: p.id,
        name: p.name,
        client: p.client,
        closedAt: p.closedAt,
        expenses: mine.reduce((n, s) => n + s._count._all, 0),
        totals: mine.map((s) => ({ currency: s.currency, total: round2(Number(s._sum.amount ?? 0)) })).sort((a, b) => b.total - a.total),
      };
    });
  }),

  create: managerProcedure.input(z.object({ name, client })).mutation(async ({ ctx, input }) => {
    await assertFree(ctx, input.name);
    const row = await ctx.db.project.create({ data: { organizationId: ctx.orgId, name: input.name, client: input.client } });
    await audit(ctx.orgId, ctx.member.id, "project.created", "project", row.id, { name: row.name });
    return row;
  }),

  update: managerProcedure.input(z.object({ id: z.string().cuid(), name, client })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await assertFree(ctx, input.name, before.id);
    const row = await ctx.db.project.update({ where: { id: before.id }, data: { name: input.name, client: input.client } });
    await audit(ctx.orgId, ctx.member.id, "project.updated", "project", row.id, { name: row.name });
    return row;
  }),

  /** Closed: its expenses keep it, new ones can't pick it. Reopening undoes that. */
  setClosed: managerProcedure.input(z.object({ id: z.string().cuid(), closed: z.boolean() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    const row = await ctx.db.project.update({ where: { id: before.id }, data: { closedAt: input.closed ? (before.closedAt ?? new Date()) : null } });
    await audit(ctx.orgId, ctx.member.id, input.closed ? "project.closed" : "project.reopened", "project", row.id, { name: row.name });
    return row;
  }),

  /** Its expenses stay, without a project. */
  remove: managerProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await ctx.db.project.delete({ where: { id: before.id } });
    await audit(ctx.orgId, ctx.member.id, "project.deleted", "project", before.id, { name: before.name });
    return { id: before.id };
  }),
});
