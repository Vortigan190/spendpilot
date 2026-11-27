import { z } from "zod";
import { protectedProcedure, router } from "../trpc";

/** How many of each kind the quick search shows. */
const EACH = 5;
const contains = (q: string) => ({ contains: q, mode: "insensitive" as const });

/**
 * Quick search (Ctrl/⌘ K): a few matches of each kind, read-only, for
 * everyone in the workspace. Never crosses workspaces: every query is scoped
 * by the member's organization.
 */
export const searchRouter = router({
  global: protectedProcedure.input(z.object({ q: z.string().trim().min(2).max(60) })).query(async ({ ctx, input }) => {
    const organizationId = ctx.orgId;
    const q = contains(input.q);
    const [subscriptions, suppliers, expenses, contracts, members] = await Promise.all([
      ctx.db.saasSubscription.findMany({
        where: { organizationId, archivedAt: null, OR: [{ name: q }, { vendor: q }] },
        orderBy: { name: "asc" },
        take: EACH,
        select: { id: true, name: true, amount: true, currency: true, billingCycle: true, status: true, logoUrl: true },
      }),
      ctx.db.supplier.findMany({
        where: { organizationId, archivedAt: null, OR: [{ name: q }, { legalName: q }, { vatNumber: q }] },
        orderBy: { name: "asc" },
        take: EACH,
        select: { id: true, name: true, vatNumber: true },
      }),
      ctx.db.expense.findMany({
        where: { organizationId, deletedAt: null, OR: [{ description: q }, { invoiceNumber: q }] },
        orderBy: { expenseDate: "desc" },
        take: EACH,
        select: { id: true, description: true, amount: true, currency: true, expenseDate: true, supplier: { select: { name: true } } },
      }),
      ctx.db.contract.findMany({
        where: { organizationId, OR: [{ title: q }, { reference: q }] },
        orderBy: { title: "asc" },
        take: EACH,
        select: { id: true, title: true, supplier: { select: { name: true } } },
      }),
      ctx.db.member.findMany({
        where: { organizationId, OR: [{ name: q }, { email: q }] },
        orderBy: { name: "asc" },
        take: EACH,
        select: { id: true, name: true, email: true },
      }),
    ]);
    return {
      subscriptions: subscriptions.map((s) => ({ ...s, amount: Number(s.amount) })),
      suppliers,
      expenses: expenses.map((e) => ({ id: e.id, description: e.description, amount: Number(e.amount), currency: e.currency, expenseDate: e.expenseDate, supplierName: e.supplier?.name ?? null })),
      contracts: contracts.map((c) => ({ id: c.id, title: c.title, supplierName: c.supplier?.name ?? null })),
      members,
    };
  }),
});
