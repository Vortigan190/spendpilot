import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { canManageSpend } from "@/server/auth/permissions";
import { syncBudgetAlerts } from "@/server/budgets/status";
import { groupQuotes, quoteStatus, today } from "@/server/contracts/rules";
import { EXPENSE_CATEGORIES } from "@/server/expenses/rules";
import { deleteFile } from "@/server/invoices/storage";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { resolveSupplier } from "@/server/suppliers/resolve";
import { editorProcedure, managerProcedure, protectedProcedure, router, type Context } from "../trpc";

/** decisionNote for quotes turned down because another one in the group was approved. */
export const OTHER_CHOSEN = "@other-chosen";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((s) => new Date(`${s}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()));
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);

const fields = z.object({
  title: z.string().trim().min(1).max(150),
  request: text(100),
  supplierName: text(120),
  departmentId: z.string().cuid().nullable().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().positive().max(1_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  quoteDate: day,
  validUntil: day.nullable().optional(),
  notes: text(2000),
});

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

async function toData(ctx: Ctx, f: z.infer<typeof fields>) {
  if (f.departmentId) {
    const d = await ctx.db.department.findFirst({ where: { id: f.departmentId, organizationId: ctx.orgId }, select: { id: true } });
    if (!d) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "departmentNotFound") });
  }
  const supplierId = await resolveSupplier({ orgId: ctx.orgId, locale: ctx.locale, plan: ctx.member.organization.plan }, f.supplierName ?? null);
  const { supplierName: _typed, ...rest } = f;
  void _typed;
  return { ...rest, supplierId, departmentId: f.departmentId ?? null, validUntil: f.validUntil ?? null };
}

async function findOwn(ctx: Ctx, id: string) {
  const row = await ctx.db.quote.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "quoteNotFound") });
  return row;
}

/** Editors change their own quotes while they wait for a decision; managers any pending one. */
function assertCanChange(ctx: Ctx, q: { createdById: string | null; status: string }) {
  if (q.status !== "PENDING") throw new TRPCError({ code: "PRECONDITION_FAILED", message: msgIn(ctx.locale, "quoteDecided") });
  if (!canManageSpend(ctx.member.role) && q.createdById !== ctx.member.id) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "quoteNotYours") });
  }
}

export const quoteRouter = router({
  /** Quotes grouped by request, cheapest open one marked. */
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.quote.findMany({
      where: { organizationId: ctx.orgId },
      omit: { fileData: true },
      include: { supplier: { select: { name: true } }, department: { select: { name: true } } },
      orderBy: { quoteDate: "desc" },
    });
    const people = await ctx.db.member.findMany({
      where: { id: { in: rows.flatMap((r) => [r.createdById, r.decidedById]).filter((x): x is string => !!x) } },
      select: { id: true, name: true },
    });
    const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
    const now = new Date();
    const quotes = rows.map((q) => ({
      id: q.id,
      title: q.title,
      request: q.request,
      supplierName: q.supplier?.name ?? null,
      departmentId: q.departmentId,
      departmentName: q.department?.name ?? null,
      category: q.category,
      amount: Number(q.amount),
      currency: q.currency,
      quoteDate: q.quoteDate,
      validUntil: q.validUntil,
      status: q.status,
      shown: quoteStatus(q, now),
      decidedBy: nameOf(q.decidedById),
      decidedAt: q.decidedAt,
      otherChosen: q.decisionNote === OTHER_CHOSEN,
      decisionNote: q.decisionNote === OTHER_CHOSEN ? null : q.decisionNote,
      expenseId: q.expenseId,
      notes: q.notes,
      createdById: q.createdById,
      createdBy: nameOf(q.createdById),
      file: q.fileName ? { name: q.fileName, size: q.fileSize } : null,
    }));
    return { groups: groupQuotes(quotes) };
  }),

  /** Anyone who can add expenses can bring in a quote; a manager decides. */
  create: editorProcedure.input(fields).mutation(async ({ ctx, input }) => {
    const row = await ctx.db.quote.create({
      data: { ...(await toData(ctx, input)), organizationId: ctx.orgId, createdById: ctx.member.id },
    });
    await audit(ctx.orgId, ctx.member.id, "quote.created", "quote", row.id, { title: row.title, amount: Number(row.amount) });
    return { id: row.id };
  }),

  update: editorProcedure.input(fields.extend({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const { id, ...rest } = input;
    const before = await findOwn(ctx, id);
    assertCanChange(ctx, before);
    await ctx.db.quote.update({ where: { id: before.id }, data: await toData(ctx, rest) });
    await audit(ctx.orgId, ctx.member.id, "quote.updated", "quote", before.id, { title: rest.title });
    return { id: before.id };
  }),

  /**
   * Approve or turn down. Approving can create the planned expense, and turns
   * down the other open quotes for the same request.
   */
  decide: managerProcedure
    .input(
      z.object({
        id: z.string().cuid(),
        decision: z.enum(["APPROVED", "REJECTED"]),
        note: text(500),
        createExpense: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const before = await findOwn(ctx, input.id);
      if (before.status !== "PENDING") throw new TRPCError({ code: "PRECONDITION_FAILED", message: msgIn(ctx.locale, "quoteDecided") });
      const now = new Date();
      const result = await ctx.db.$transaction(async (tx) => {
        let expenseId: string | null = null;
        if (input.decision === "APPROVED" && input.createExpense) {
          const e = await tx.expense.create({
            data: {
              organizationId: ctx.orgId,
              createdById: ctx.member.id,
              description: before.title,
              supplierId: before.supplierId,
              departmentId: before.departmentId,
              category: before.category,
              amount: before.amount,
              currency: before.currency,
              expenseDate: today(now),
              status: "PLANNED",
              notes: before.notes,
            },
            select: { id: true },
          });
          expenseId = e.id;
        }
        await tx.quote.update({
          where: { id: before.id },
          data: { status: input.decision, decidedById: ctx.member.id, decidedAt: now, decisionNote: input.note ?? null, expenseId },
        });
        let others = 0;
        if (input.decision === "APPROVED" && before.request?.trim()) {
          const res = await tx.quote.updateMany({
            where: {
              organizationId: ctx.orgId,
              id: { not: before.id },
              status: "PENDING",
              request: { equals: before.request.trim(), mode: "insensitive" },
            },
            data: { status: "REJECTED", decidedById: ctx.member.id, decidedAt: now, decisionNote: OTHER_CHOSEN },
          });
          others = res.count;
        }
        return { expenseId, others };
      });
      await audit(ctx.orgId, ctx.member.id, input.decision === "APPROVED" ? "quote.approved" : "quote.rejected", "quote", before.id, {
        title: before.title,
        expenseId: result.expenseId,
        othersRejected: result.others,
      });
      if (result.expenseId) await syncBudgetAlerts(ctx.orgId);
      return result;
    }),

  /** Admins, or whoever added it while it still waits for a decision. */
  remove: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    const admin = ctx.member.role === "OWNER" || ctx.member.role === "ADMIN";
    if (!admin) assertCanChange(ctx, before);
    if (before.fileUrl) await deleteFile(before.fileUrl).catch(() => {});
    await ctx.db.quote.delete({ where: { id: before.id } });
    await audit(ctx.orgId, ctx.member.id, "quote.deleted", "quote", before.id, { title: before.title });
    return { id: before.id };
  }),
});
