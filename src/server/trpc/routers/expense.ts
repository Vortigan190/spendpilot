import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { PLAN_LIMITS } from "@/lib/plans";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, canAddExpense, paidFields, shownStatus, summarize } from "@/server/expenses/rules";
import { canEditExpense } from "@/server/auth/permissions";
import { day, expenseFields, toExpenseData, vatFits } from "@/server/expenses/input";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { resolveSupplier } from "@/server/suppliers/resolve";
import { syncBudgetAlerts } from "@/server/budgets/status";
import { duplicateGroups, firstLookAlike, type DupExpense } from "@/server/expenses/duplicates";
import { EInvoiceError, extractXml, MAX_EINVOICE_BYTES, parseFatturaPA, paymentMethodOf, type EInvoice } from "@/server/einvoice/fatturapa";
import { normalizeVat } from "@/lib/vat";
import { inCurrency } from "@/lib/fx";
import { getRates } from "@/server/fx/rates";
import { adminProcedure, editorProcedure, protectedProcedure, router, type Context } from "../trpc";

const fields = expenseFields;
const toData = toExpenseData;

/** Editors change only the expenses they added; managers and up, any. */
function assertCanEdit(ctx: Context & { member: NonNullable<Context["member"]> }, row: { createdById: string | null }) {
  if (!canEditExpense(ctx.member.role, ctx.member.id, row.createdById)) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "expenseNotYours") });
  }
}

const include = {
  createdBy: { select: { name: true } },
  supplier: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  project: { select: { id: true, name: true } },
} as const;

type Row = Prisma.ExpenseGetPayload<{ include: typeof include }>;

const dupSelect = {
  id: true,
  description: true,
  supplierId: true,
  amount: true,
  currency: true,
  expenseDate: true,
  invoiceNumber: true,
  status: true,
  duplicateOk: true,
} as const;

const dupOf = (r: Prisma.ExpenseGetPayload<{ select: typeof dupSelect }>): DupExpense => ({ ...r, amount: Number(r.amount) });

function toDTO(r: Row, now = new Date()) {
  return {
    id: r.id,
    description: r.description,
    supplierId: r.supplierId,
    supplierName: r.supplier?.name ?? null,
    departmentId: r.departmentId,
    departmentName: r.department?.name ?? null,
    projectId: r.projectId,
    projectName: r.project?.name ?? null,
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
    createdById: r.createdById,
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

/** The project must be one of this workspace's, and open unless the expense already had it. */
async function assertProject(ctx: Context & { orgId: string }, id: string | null | undefined, current?: string | null) {
  if (!id || id === current) return;
  const found = await ctx.db.project.findFirst({ where: { id, organizationId: ctx.orgId, closedAt: null }, select: { id: true } });
  if (!found) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "projectNotFound") });
}

/** The department must be one of this workspace's. */
async function assertDepartment(ctx: Context & { orgId: string }, id: string | null | undefined) {
  if (!id) return;
  const found = await ctx.db.department.findFirst({ where: { id, organizationId: ctx.orgId }, select: { id: true } });
  if (!found) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "departmentNotFound") });
}

/**
 * A VAT number read from an e-invoice goes onto the supplier when it has none
 * and no other supplier already uses it. Anything doubtful is left alone.
 */
async function adoptVat(ctx: Context & { orgId: string }, supplierId: string | null, raw: string | null | undefined) {
  if (!supplierId || !raw) return;
  const vat = normalizeVat(raw, "IT");
  if (!vat.ok) return;
  const taken = await ctx.db.supplier.findFirst({ where: { organizationId: ctx.orgId, vatNumber: vat.value, id: { not: supplierId } }, select: { id: true } });
  if (taken) return;
  await ctx.db.supplier.updateMany({ where: { id: supplierId, organizationId: ctx.orgId, vatNumber: null }, data: { vatNumber: vat.value } });
}

const supplierCtx = (ctx: Context & { orgId: string; member: NonNullable<Context["member"]> }) => ({
  orgId: ctx.orgId,
  locale: ctx.locale,
  plan: ctx.member.organization.plan,
});

export const expenseRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          from: day.optional(),
          to: day.optional(),
          category: z.enum(EXPENSE_CATEGORIES).optional(),
          status: z.enum([...EXPENSE_STATUSES, "OVERDUE"]).optional(),
          supplierId: z.string().cuid().optional(),
          departmentId: z.string().cuid().optional(),
          projectId: z.string().cuid().optional(),
          q: z.string().trim().max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const where: Prisma.ExpenseWhereInput = { organizationId: ctx.orgId, deletedAt: null };
      if (input?.from || input?.to) where.expenseDate = { gte: input.from, lte: input.to };
      if (input?.category) where.category = input.category;
      if (input?.supplierId) where.supplierId = input.supplierId;
      if (input?.departmentId) where.departmentId = input.departmentId;
      if (input?.projectId) where.projectId = input.projectId;
      if (input?.status === "OVERDUE") {
        where.status = { in: ["PLANNED", "INVOICED", "PARTIALLY_PAID"] };
        where.dueDate = { lt: todayUtc() };
      } else if (input?.status) {
        where.status = input.status;
      }
      if (input?.q) {
        where.OR = [
          { description: { contains: input.q, mode: "insensitive" } },
          { supplier: { name: { contains: input.q, mode: "insensitive" } } },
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
    // In the workspace's currency: other currencies converted at the ECB rate, or left out and counted.
    const main = ctx.member.organization.currency;
    const { rows: same, note: fx } = inCurrency(rows.map((r) => ({ ...r, amount: Number(r.amount) })), main, await getRates());
    return {
      ...summarize(same, new Date(), main),
      currency: main,
      fx,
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
    await assertDepartment(ctx, input.departmentId);
    await assertProject(ctx, input.projectId);
    const supplierId = await resolveSupplier(supplierCtx(ctx), input.supplierName);
    await adoptVat(ctx, supplierId, input.supplierVatNumber);
    const row = await ctx.db.expense.create({
      data: { ...toData(input, supplierId), organizationId: ctx.orgId, createdById: ctx.member.id },
      include,
    });
    await audit(ctx.orgId, ctx.member.id, "expense.created", "expense", row.id, {
      description: row.description,
      amount: Number(row.amount),
      currency: row.currency,
    });
    await syncBudgetAlerts(ctx.orgId);
    // Saved either way; the page warns when it looks like one already there.
    const recent = await ctx.db.expense.findMany({
      where: { organizationId: ctx.orgId, deletedAt: null, id: { not: row.id }, expenseDate: { gte: new Date(row.expenseDate.getTime() - 60 * 86_400_000) } },
      select: dupSelect,
      take: 2000,
    });
    const twin = firstLookAlike(dupOf(row), recent.map(dupOf));
    return { ...toDTO(row), lookAlike: twin ? { id: twin.id, description: twin.description, expenseDate: twin.expenseDate } : null };
  }),

  /**
   * Reads an Italian e-invoice (.xml or signed .xml.p7m) and returns a new
   * expense to check and save. Nothing is stored here; the file isn't kept.
   */
  readEInvoice: editorProcedure
    .input(z.object({ fileName: z.string().max(255), base64: z.string().max(Math.ceil((MAX_EINVOICE_BYTES * 4) / 3) + 8) }))
    .mutation(async ({ ctx, input }) => {
      let doc: EInvoice;
      try {
        doc = parseFatturaPA(extractXml(Uint8Array.from(Buffer.from(input.base64, "base64"))));
      } catch (err) {
        const code = err instanceof EInvoiceError ? err.code : "unreadable";
        throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, `einvoice_${code}`) });
      }
      // A supplier already known by this VAT number keeps its name (and its usual category).
      const vat = doc.supplier.vatNumber ? normalizeVat(doc.supplier.vatNumber, "IT") : null;
      const known = vat?.ok
        ? await ctx.db.supplier.findFirst({ where: { organizationId: ctx.orgId, vatNumber: vat.value }, select: { name: true, defaultCategory: true } })
        : null;
      const description = (doc.description ?? (doc.number ? msgIn(ctx.locale, "einvoice_description", { number: doc.number }) : input.fileName)).slice(0, 200);
      return {
        kind: doc.kind,
        documents: doc.documents,
        supplierKnown: !!known,
        prefill: {
          description,
          supplierName: known?.name ?? doc.supplier.name,
          supplierVatNumber: doc.supplier.vatNumber,
          category: known?.defaultCategory ?? undefined,
          amount: doc.total ?? undefined,
          vatAmount: doc.vat,
          currency: doc.currency,
          // Noon UTC: the same calendar day in every time zone the form may run in.
          expenseDate: doc.date ? new Date(`${doc.date}T12:00:00Z`) : undefined,
          dueDate: doc.dueDate ? new Date(`${doc.dueDate}T12:00:00Z`) : null,
          status: "INVOICED" as const,
          paymentMethod: paymentMethodOf(doc.paymentCode),
          invoiceNumber: doc.number,
          notes: msgIn(ctx.locale, "einvoice_note", { file: input.fileName }),
        },
      };
    }),

  /**
   * Reads a batch of e-invoices and saves one expense per readable invoice.
   * Credit notes, other document kinds, invoices already on file and files
   * past the month's plan limit are reported back, not imported.
   */
  importEInvoices: editorProcedure
    .input(
      z.object({
        files: z
          .array(z.object({ fileName: z.string().max(255), base64: z.string().max(Math.ceil((MAX_EINVOICE_BYTES * 4) / 3) + 8) }))
          .min(1)
          .max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const plan = ctx.member.organization.plan;
      const limit = PLAN_LIMITS[plan].expensesPerMonth;
      let added = await addedThisMonth(ctx);
      // One look at the recent expenses covers the duplicate check for the whole batch.
      const recent = await ctx.db.expense.findMany({
        where: { organizationId: ctx.orgId, deletedAt: null, expenseDate: { gte: new Date(Date.now() - 460 * 86_400_000) } },
        select: { invoiceNumber: true, supplier: { select: { vatNumber: true } } },
        take: 5000,
      });
      const onFile = new Set(
        recent.filter((r) => r.invoiceNumber).map((r) => `${r.supplier?.vatNumber ?? ""}|${r.invoiceNumber!.trim().toLowerCase()}`),
      );

      type Outcome =
        | { fileName: string; ok: true; description: string; amount: number; currency: string }
        | { fileName: string; ok: false; reason: "creditNote" | "other" | "duplicate" | "limit" | string };
      const results: Outcome[] = [];
      let created = 0;
      for (const file of input.files) {
        let doc: EInvoice;
        try {
          doc = parseFatturaPA(extractXml(Uint8Array.from(Buffer.from(file.base64, "base64"))));
        } catch (err) {
          results.push({ fileName: file.fileName, ok: false, reason: err instanceof EInvoiceError ? err.code : "unreadable" });
          continue;
        }
        if (doc.kind !== "invoice") {
          results.push({ fileName: file.fileName, ok: false, reason: doc.kind === "creditNote" ? "creditNote" : "other" });
          continue;
        }
        const vat = doc.supplier.vatNumber ? normalizeVat(doc.supplier.vatNumber, "IT") : null;
        const dupKey = doc.number ? `${vat?.ok ? vat.value : ""}|${doc.number.trim().toLowerCase()}` : null;
        if (dupKey && onFile.has(dupKey)) {
          results.push({ fileName: file.fileName, ok: false, reason: "duplicate" });
          continue;
        }
        if (!canAddExpense(added, limit)) {
          results.push({ fileName: file.fileName, ok: false, reason: "limit" });
          continue;
        }
        const known = vat?.ok
          ? await ctx.db.supplier.findFirst({ where: { organizationId: ctx.orgId, vatNumber: vat.value }, select: { name: true, defaultCategory: true } })
          : null;
        // The same shape the single-file flow prefills; parsing it applies the form's defaults.
        const parsed = fields.parse({
          description: (doc.description ?? (doc.number ? msgIn(ctx.locale, "einvoice_description", { number: doc.number }) : file.fileName)).slice(0, 200),
          supplierName: known?.name ?? doc.supplier.name,
          supplierVatNumber: doc.supplier.vatNumber,
          category: known?.defaultCategory ?? undefined,
          type: "ONE_TIME",
          amount: doc.total ?? 0,
          vatAmount: doc.vat,
          currency: doc.currency,
          expenseDate: doc.date ?? new Date().toISOString().slice(0, 10),
          dueDate: doc.dueDate ?? null,
          status: "INVOICED",
          paymentMethod: paymentMethodOf(doc.paymentCode),
          invoiceNumber: doc.number,
          notes: msgIn(ctx.locale, "einvoice_note", { file: file.fileName }),
        });
        if (!vatFits(parsed) || parsed.amount <= 0) {
          results.push({ fileName: file.fileName, ok: false, reason: "unreadable" });
          continue;
        }
        const supplierId = await resolveSupplier(supplierCtx(ctx), parsed.supplierName);
        await adoptVat(ctx, supplierId, parsed.supplierVatNumber);
        const row = await ctx.db.expense.create({
          data: { ...toData(parsed, supplierId), organizationId: ctx.orgId, createdById: ctx.member.id },
          select: { id: true, description: true, amount: true, currency: true },
        });
        await audit(ctx.orgId, ctx.member.id, "expense.created", "expense", row.id, {
          description: row.description,
          amount: Number(row.amount),
          currency: row.currency,
        });
        if (dupKey) onFile.add(dupKey);
        added += 1;
        created += 1;
        results.push({ fileName: file.fileName, ok: true, description: row.description, amount: Number(row.amount), currency: row.currency });
      }
      if (created > 0) await syncBudgetAlerts(ctx.orgId);
      return { results, created };
    }),

  /** Look-alike expenses from the last year, grouped, for the page to show and resolve. */
  duplicates: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.expense.findMany({
      where: { organizationId: ctx.orgId, deletedAt: null, expenseDate: { gte: new Date(Date.now() - 400 * 86_400_000) } },
      include,
      orderBy: { expenseDate: "desc" },
      take: 5000,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    return duplicateGroups(rows.map(dupOf)).map((g) => g.map((e) => toDTO(byId.get(e.id)!)));
  }),

  /** "Not a duplicate": the group stops showing until a new look-alike comes in. */
  markNotDuplicate: editorProcedure.input(z.object({ ids: z.array(z.string().cuid()).min(2).max(50) })).mutation(async ({ ctx, input }) => {
    const { count } = await ctx.db.expense.updateMany({ where: { organizationId: ctx.orgId, id: { in: input.ids } }, data: { duplicateOk: true } });
    for (const id of input.ids) await audit(ctx.orgId, ctx.member.id, "expense.duplicate_dismissed", "expense", id, { count: input.ids.length });
    return { count };
  }),

  update: editorProcedure
    .input(fields.extend({ id: z.string().cuid() }).refine(vatFits, { path: ["vatAmount"] }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...rest } = input;
      const before = await findOwn(ctx, id);
      assertCanEdit(ctx, before);
      await assertDepartment(ctx, rest.departmentId);
      await assertProject(ctx, rest.projectId, before.projectId);
      const data = toData(rest, await resolveSupplier(supplierCtx(ctx), rest.supplierName));
      const row = await ctx.db.expense.update({ where: { id: before.id }, data, include });
      const changed = (Object.keys(data) as (keyof typeof data)[]).filter(
        (k) => String(data[k] ?? "") !== String((before as Record<string, unknown>)[k] ?? ""),
      );
      if (changed.length) await audit(ctx.orgId, ctx.member.id, "expense.updated", "expense", row.id, { changed });
      await syncBudgetAlerts(ctx.orgId);
      return toDTO(row);
    }),

  markPaid: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    assertCanEdit(ctx, before);
    const row = await ctx.db.expense.update({ where: { id: before.id }, data: paidFields(), include });
    await audit(ctx.orgId, ctx.member.id, "expense.paid", "expense", row.id, { from: before.status });
    return toDTO(row);
  }),

  /** Admins only. Kept for the audit trail; `restore` brings it back. */
  remove: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    await ctx.db.expense.update({ where: { id: before.id }, data: { deletedAt: new Date() } });
    await audit(ctx.orgId, ctx.member.id, "expense.deleted", "expense", before.id, { description: before.description });
    await syncBudgetAlerts(ctx.orgId);
    return { id: before.id };
  }),

  restore: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id, true);
    await ctx.db.expense.update({ where: { id: before.id }, data: { deletedAt: null } });
    await audit(ctx.orgId, ctx.member.id, "expense.restored", "expense", before.id);
    await syncBudgetAlerts(ctx.orgId);
    return { id: before.id };
  }),
});
