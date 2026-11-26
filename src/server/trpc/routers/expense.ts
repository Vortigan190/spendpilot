import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { PLAN_LIMITS } from "@/lib/plans";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  EXPENSE_TYPES,
  PAYMENT_METHODS,
  canAddExpense,
  paidFields,
  shownStatus,
  summarize,
} from "@/server/expenses/rules";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { adminProcedure, editorProcedure, protectedProcedure, router, type Context } from "../trpc";

/** A calendar day from <input type="date">, kept as UTC midnight. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((s) => new Date(`${s}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

const fields = z.object({
  description: z.string().trim().min(1).max(200),
  supplierName: optionalText(120),
  category: z.enum(EXPENSE_CATEGORIES),
  type: z.enum(EXPENSE_TYPES),
  amount: z.number().positive().max(100_000_000),
  vatAmount: z.number().nonnegative().max(100_000_000).nullable().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  expenseDate: day,
  dueDate: day.nullable().optional(),
  paidAt: day.nullable().optional(),
  status: z.enum(EXPENSE_STATUSES),
  paymentMethod: z.enum(PAYMENT_METHODS).nullable().optional(),
  invoiceNumber: optionalText(60),
  employeeName: optionalText(120),
  notes: optionalText(2000),
});

type Fields = z.infer<typeof fields>;

/** VAT can't exceed the gross amount; a payment date only means something once paid. */
function toData(f: Fields) {
  return {
    ...f,
    vatAmount: f.vatAmount ?? null,
    dueDate: f.dueDate ?? null,
    paymentMethod: f.paymentMethod ?? null,
    // Logged as paid with no date: it was paid when it happened.
    paidAt: f.status === "PAID" ? (f.paidAt ?? f.expenseDate) : null,
  };
}

const vatFits = (f: { amount: number; vatAmount?: number | null }) => f.vatAmount == null || f.vatAmount <= f.amount;

type Row = Prisma.ExpenseGetPayload<{ include: { createdBy: { select: { name: true } } } }>;

function toDTO(r: Row, now = new Date()) {
  return {
    id: r.id,
    description: r.description,
    supplierName: r.supplierName,
    category: r.category,
    type: r.type,
    amount: Number(r.amount),
    vatAmount: r.vatAmount === null ? null : Number(r.vatAmount),
    currency: r.currency,
    expenseDate: r.expenseDate,
    dueDate: r.dueDate,
    paidAt: r.paidAt,
    status: r.status,
    shownStatus: shownStatus(r, now),
    paymentMethod: r.paymentMethod,
    invoiceNumber: r.invoiceNumber,
    employeeName: r.employeeName,
    notes: r.notes,
    createdBy: r.createdBy?.name ?? null,
    createdAt: r.createdAt,
  };
}

export type ExpenseDTO = ReturnType<typeof toDTO>;

const startOfMonth = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), 1);
const todayUtc = (now = new Date()) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

/** Added this calendar month, deleted ones included: deleting doesn't give the allowance back. */
async function addedThisMonth(ctx: Context & { orgId: string }) {
  return ctx.db.expense.count({ where: { organizationId: ctx.orgId, createdAt: { gte: startOfMonth() } } });
}

async function findOwn(ctx: Context & { orgId: string }, id: string, deleted = false) {
  const row = await ctx.db.expense.findFirst({
    where: { id, organizationId: ctx.orgId, deletedAt: deleted ? { not: null } : null },
  });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "expenseNotFound") });
  return row;
}

const include = { createdBy: { select: { name: true } } } as const;

export const expenseRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          from: day.optional(),
          to: day.optional(),
          category: z.enum(EXPENSE_CATEGORIES).optional(),
          status: z.enum([...EXPENSE_STATUSES, "OVERDUE"]).optional(),
          q: z.string().trim().max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const where: Prisma.ExpenseWhereInput = { organizationId: ctx.orgId, deletedAt: null };
      if (input?.from || input?.to) where.expenseDate = { gte: input.from, lte: input.to };
      if (input?.category) where.category = input.category;
      if (input?.status === "OVERDUE") {
        where.status = { in: ["PLANNED", "INVOICED", "PARTIALLY_PAID"] };
        where.dueDate = { lt: todayUtc() };
      } else if (input?.status) {
        where.status = input.status;
      }
      if (input?.q) {
        where.OR = [
          { description: { contains: input.q, mode: "insensitive" } },
          { supplierName: { contains: input.q, mode: "insensitive" } },
          { invoiceNumber: { contains: input.q, mode: "insensitive" } },
        ];
      }
      const rows = await ctx.db.expense.findMany({
        where,
        include,
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
        take: 2000,
      });
      const now = new Date();
      return rows.map((r) => toDTO(r, now));
    }),

  /** The cards at the top: this month, still to pay, overdue, and the plan allowance. */
  summary: protectedProcedure.query(async ({ ctx }) => {
    const [rows, added] = await Promise.all([
      ctx.db.expense.findMany({
        where: { organizationId: ctx.orgId, deletedAt: null },
        select: { amount: true, currency: true, expenseDate: true, dueDate: true, status: true, category: true },
      }),
      addedThisMonth(ctx),
    ]);
    const limit = PLAN_LIMITS[ctx.member.organization.plan].expensesPerMonth;
    return {
      ...summarize(rows.map((r) => ({ ...r, amount: Number(r.amount) }))),
      total: rows.length,
      usage: { added, limit: Number.isFinite(limit) ? limit : null },
    };
  }),

  create: editorProcedure.input(fields.refine(vatFits, { path: ["vatAmount"] })).mutation(async ({ ctx, input }) => {
    const plan = ctx.member.organization.plan;
    const limit = PLAN_LIMITS[plan].expensesPerMonth;
    if (!canAddExpense(await addedThisMonth(ctx), limit)) {
      throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "expenseLimit", { limit }) });
    }
    const row = await ctx.db.expense.create({
      data: { ...toData(input), organizationId: ctx.orgId, createdById: ctx.member.id },
      include,
    });
    await audit(ctx.orgId, ctx.member.id, "expense.created", "expense", row.id, {
      description: row.description,
      amount: Number(row.amount),
      currency: row.currency,
    });
    return toDTO(row);
  }),

  update: editorProcedure
    .input(fields.extend({ id: z.string().cuid() }).refine(vatFits, { path: ["vatAmount"] }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...rest } = input;
      const before = await findOwn(ctx, id);
      const data = toData(rest);
      const row = await ctx.db.expense.update({ where: { id: before.id }, data, include });
      const changed = (Object.keys(data) as (keyof typeof data)[]).filter(
        (k) => String(data[k] ?? "") !== String((before as Record<string, unknown>)[k] ?? ""),
      );
      if (changed.length) await audit(ctx.orgId, ctx.member.id, "expense.updated", "expense", row.id, { changed });
      return toDTO(row);
    }),

  markPaid: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    const row = await ctx.db.expense.update({ where: { id: before.id }, data: paidFields(), include });
    await audit(ctx.orgId, ctx.member.id, "expense.paid", "expense", row.id, { from: before.status });
    return toDTO(row);
  }),

  /** Admins only. Kept for the audit trail; `restore` brings it back. */
  remove: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await ctx.db.expense.update({ where: { id: before.id }, data: { deletedAt: new Date() } });
    await audit(ctx.orgId, ctx.member.id, "expense.deleted", "expense", before.id, { description: before.description });
    return { id: before.id };
  }),

  restore: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id, true);
    await ctx.db.expense.update({ where: { id: before.id }, data: { deletedAt: null } });
    await audit(ctx.orgId, ctx.member.id, "expense.restored", "expense", before.id);
    return { id: before.id };
  }),
});
