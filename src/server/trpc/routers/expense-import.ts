import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { PLAN_LIMITS } from "@/lib/plans";
import { syncBudgetAlerts } from "@/server/budgets/status";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES } from "@/server/expenses/rules";
import {
  IMPORT_FIELDS,
  REQUIRED_FIELDS,
  checkRows,
  guessMapping,
  hasBothSigns,
  importable,
  importableByDefault,
  readCsv,
  type ImportOptions,
  type Mapping,
  type RowResult,
} from "@/server/imports/expense-csv";
import { canManageSpend } from "@/server/auth/permissions";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { findByName, nameKey } from "@/server/suppliers/rules";
import { editorProcedure, protectedProcedure, router, type Context } from "../trpc";

const file = {
  text: z.string().max(2_500_000),
  fileName: z.string().trim().min(1).max(200),
};
const mappingSchema = z.object(
  Object.fromEntries(IMPORT_FIELDS.map((f) => [f, z.number().int().min(0).max(500).nullable()])) as Record<
    (typeof IMPORT_FIELDS)[number],
    z.ZodNullable<z.ZodNumber>
  >,
);
const optionsSchema = z.object({
  dateOrder: z.enum(["auto", "dmy", "mdy"]),
  signs: z.enum(["auto", "abs", "negativeOnly"]),
  defaultCategory: z.enum(EXPENSE_CATEGORIES),
  defaultStatus: z.enum(EXPENSE_STATUSES),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/),
});

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

const startOfMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

/** Reads the file and checks every row against the mapping, duplicates included. */
async function analyse(ctx: Ctx, text: string, mapping: Mapping | undefined, options: ImportOptions) {
  const table = readCsv(text);
  if (!table.header.length || !table.rows.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "importEmpty") });
  }
  const map = mapping ?? guessMapping(table.header);
  if (IMPORT_FIELDS.some((f) => map[f] !== null && map[f]! >= table.header.length)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "importBadColumn") });
  }
  const departments = await ctx.db.department.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true } });

  // First pass for the dates, then the expenses already recorded in that range.
  let rows = checkRows(table, map, options, { departments, existing: [] });
  const days = rows.flatMap((r) => (r.draft ? [r.draft.expenseDate.getTime()] : []));
  if (days.length) {
    const existing = await ctx.db.expense.findMany({
      where: {
        organizationId: ctx.orgId,
        deletedAt: null,
        expenseDate: { gte: new Date(Math.min(...days)), lte: new Date(Math.max(...days)) },
      },
      select: { expenseDate: true, amount: true, description: true, supplier: { select: { name: true } } },
    });
    rows = checkRows(table, map, options, {
      departments,
      existing: existing.map((e) => ({
        expenseDate: e.expenseDate,
        amount: Number(e.amount),
        description: e.description,
        supplierName: e.supplier?.name ?? null,
      })),
    });
  }
  return { table, mapping: map, rows };
}

/** Supplier names in these rows that aren't suppliers yet (one per name, ignoring "S.r.l." and case). */
async function newSupplierNames(ctx: Ctx, rows: RowResult[]) {
  const known = await ctx.db.supplier.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, name: true } });
  const fresh = new Map<string, string>();
  for (const r of rows) {
    const name = r.draft?.supplierName;
    if (!name || findByName(known, name)) continue;
    if (!fresh.has(nameKey(name))) fresh.set(nameKey(name), name);
  }
  return { known, fresh: [...fresh.values()] };
}

async function allowance(ctx: Ctx) {
  const limits = PLAN_LIMITS[ctx.member.organization.plan];
  const [added, activeSuppliers] = await Promise.all([
    ctx.db.expense.count({ where: { organizationId: ctx.orgId, createdAt: { gte: startOfMonth() } } }),
    ctx.db.supplier.count({ where: { organizationId: ctx.orgId, archivedAt: null } }),
  ]);
  return {
    expenses: Number.isFinite(limits.expensesPerMonth) ? Math.max(0, limits.expensesPerMonth - added) : null,
    suppliers: Number.isFinite(limits.suppliers) ? Math.max(0, limits.suppliers - activeSuppliers) : null,
  };
}

const slim = (r: RowResult) => ({ ...r, selected: importableByDefault(r), canImport: importable(r) });

export const expenseImportRouter = router({
  /** What the file holds and what importing it would do. Writes nothing. */
  preview: editorProcedure
    .input(z.object({ ...file, mapping: mappingSchema.optional(), options: optionsSchema }))
    .mutation(async ({ ctx, input }) => {
      const { table, mapping, rows } = await analyse(ctx, input.text, input.mapping, input.options);
      const [{ fresh }, room, previous] = await Promise.all([
        newSupplierNames(ctx, rows.filter(importableByDefault)),
        allowance(ctx),
        ctx.db.expenseImport.findFirst({
          where: { organizationId: ctx.orgId, fileHash: hashOf(input.text), undoneAt: null },
          select: { createdAt: true, importedRows: true },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      return {
        header: table.header,
        sample: table.rows.slice(0, 3),
        truncated: table.truncated,
        mapping,
        missing: REQUIRED_FIELDS.filter((f) => mapping[f] === null),
        bothSigns: hasBothSigns(table, mapping.amount),
        rows: rows.map(slim),
        counts: {
          total: rows.length,
          ready: rows.filter(importableByDefault).length,
          errors: rows.filter((r) => r.errors.length).length,
          duplicates: rows.filter((r) => r.duplicate).length,
          skipped: rows.filter((r) => r.skipped).length,
          warnings: rows.filter((r) => r.draft && r.warnings.some((w) => w !== "income")).length,
        },
        newSuppliers: fresh.length,
        allowance: room,
        previous,
      };
    }),

  /** Imports the chosen lines. The file is read again here: nothing from the page is trusted. */
  run: editorProcedure
    .input(
      z.object({
        ...file,
        mapping: mappingSchema,
        options: optionsSchema,
        lines: z.array(z.number().int().min(2)).min(1).max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { table, mapping, rows } = await analyse(ctx, input.text, input.mapping, input.options);
      const missing = REQUIRED_FIELDS.filter((f) => mapping[f] === null);
      if (missing.length) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "importMissingFields") });
      const wanted = new Set(input.lines);
      const chosen = rows.filter((r) => wanted.has(r.line) && importable(r));
      if (!chosen.length) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "importNothing") });

      const room = await allowance(ctx);
      if (room.expenses !== null && chosen.length > room.expenses) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: msgIn(ctx.locale, "importLimit", { count: chosen.length, remaining: room.expenses }),
        });
      }
      const { known, fresh } = await newSupplierNames(ctx, chosen);
      if (room.suppliers !== null && fresh.length > room.suppliers) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: msgIn(ctx.locale, "importSupplierLimit", { count: fresh.length, remaining: room.suppliers }),
        });
      }

      const result = await ctx.db.$transaction(async (tx) => {
        const created = fresh.length
          ? await tx.supplier.createManyAndReturn({
              data: fresh.map((name) => ({ organizationId: ctx.orgId, name })),
              select: { id: true, name: true },
            })
          : [];
        const suppliers = [...known, ...created];
        const record = await tx.expenseImport.create({
          data: {
            organizationId: ctx.orgId,
            fileName: input.fileName,
            fileHash: hashOf(input.text),
            totalRows: table.rows.length,
            importedRows: chosen.length,
            skippedRows: table.rows.length - chosen.length,
            mapping: { columns: mapping, options: input.options } as Prisma.InputJsonValue,
            createdById: ctx.member.id,
          },
        });
        await tx.expense.createMany({
          data: chosen.map(({ draft: d }) => ({
            organizationId: ctx.orgId,
            importId: record.id,
            createdById: ctx.member.id,
            description: d!.description,
            supplierId: d!.supplierName ? (findByName(suppliers, d!.supplierName)?.id ?? null) : null,
            departmentId: d!.departmentId,
            category: d!.category,
            amount: d!.amount,
            vatAmount: d!.vatAmount,
            currency: d!.currency,
            expenseDate: d!.expenseDate,
            dueDate: d!.dueDate,
            paidAt: d!.status === "PAID" ? d!.expenseDate : null,
            status: d!.status,
            invoiceNumber: d!.invoiceNumber,
            notes: d!.notes,
          })),
        });
        return { id: record.id, suppliers: created.length };
      });

      await audit(ctx.orgId, ctx.member.id, "expense.imported", "expenseImport", result.id, {
        fileName: input.fileName,
        imported: chosen.length,
        newSuppliers: result.suppliers,
      });
      await syncBudgetAlerts(ctx.orgId);
      return { id: result.id, imported: chosen.length, newSuppliers: result.suppliers };
    }),

  /** Recent imports, newest first. */
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.expenseImport.findMany({
      where: { organizationId: ctx.orgId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, fileName: true, totalRows: true, importedRows: true, skippedRows: true, createdAt: true, undoneAt: true, createdById: true },
    });
    const names = await ctx.db.member.findMany({
      where: { id: { in: rows.map((r) => r.createdById).filter((x): x is string => !!x) } },
      select: { id: true, name: true },
    });
    return rows.map((r) => ({ ...r, createdBy: names.find((n) => n.id === r.createdById)?.name ?? null }));
  }),

  /** Deletes (softly, so each can still be restored) the expenses an import created. */
  undo: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const record = await ctx.db.expenseImport.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
    if (!record) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "importNotFound") });
    if (record.undoneAt) throw new TRPCError({ code: "PRECONDITION_FAILED", message: msgIn(ctx.locale, "importAlreadyUndone") });
    if (record.createdById !== ctx.member.id && !canManageSpend(ctx.member.role)) {
      throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "importNotYours") });
    }
    const now = new Date();
    const [removed] = await ctx.db.$transaction([
      ctx.db.expense.updateMany({ where: { importId: record.id, deletedAt: null }, data: { deletedAt: now } }),
      ctx.db.expenseImport.update({ where: { id: record.id }, data: { undoneAt: now } }),
    ]);
    await audit(ctx.orgId, ctx.member.id, "expense.import_undone", "expenseImport", record.id, { removed: removed.count });
    await syncBudgetAlerts(ctx.orgId);
    return { removed: removed.count };
  }),
});
