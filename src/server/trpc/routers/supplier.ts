import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { PLAN_LIMITS } from "@/lib/plans";
import { normalizeVat } from "@/lib/vat";
import { EXPENSE_CATEGORIES } from "@/server/expenses/rules";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { activeSuppliers, assertSupplierRoom } from "@/server/suppliers/resolve";
import { findByName } from "@/server/suppliers/rules";
import { adminProcedure, managerProcedure, protectedProcedure, router, type Context } from "../trpc";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

const fields = z.object({
  name: z.string().trim().min(1).max(120),
  legalName: optionalText(160),
  vatNumber: optionalText(40),
  email: z.union([z.literal(""), z.string().trim().email().max(160)]).nullable().optional().transform((v) => v || null),
  phone: optionalText(40),
  website: optionalText(200),
  address: optionalText(300),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .nullable()
    .optional()
    .transform((v) => v || null),
  defaultCategory: z.enum(EXPENSE_CATEGORIES).nullable().optional().transform((v) => v ?? null),
  notes: optionalText(2000),
});

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

/** Name and VAT number must not belong to another supplier; the VAT number must be valid. */
async function checked(ctx: Ctx, input: z.infer<typeof fields>, selfId?: string) {
  const others = (
    await ctx.db.supplier.findMany({
      where: { organizationId: ctx.orgId },
      select: { id: true, name: true, vatNumber: true },
    })
  ).filter((s) => s.id !== selfId);

  const sameName = findByName(others, input.name);
  if (sameName) throw new TRPCError({ code: "CONFLICT", message: msgIn(ctx.locale, "supplierExists", { name: sameName.name }) });

  let vatNumber: string | null = null;
  if (input.vatNumber) {
    const vat = normalizeVat(input.vatNumber, input.country ?? "IT");
    if (!vat.ok) {
      throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, vat.reason === "checksum" ? "vatChecksum" : "vatFormat") });
    }
    const sameVat = others.find((s) => s.vatNumber === vat.value);
    if (sameVat) throw new TRPCError({ code: "CONFLICT", message: msgIn(ctx.locale, "supplierVatExists", { name: sameVat.name }) });
    vatNumber = vat.value;
  }
  return { ...input, vatNumber };
}

async function findOwn(ctx: Ctx, id: string) {
  const row = await ctx.db.supplier.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "supplierNotFound") });
  return row;
}

const startOfYear = () => new Date(Date.UTC(new Date().getFullYear(), 0, 1));

export const supplierRouter = router({
  /** Every supplier with what was spent with it this year and how many expenses it has. */
  list: protectedProcedure.input(z.object({ archived: z.boolean().optional() }).optional()).query(async ({ ctx, input }) => {
    const [rows, year, all, active] = await Promise.all([
      ctx.db.supplier.findMany({
        where: { organizationId: ctx.orgId, archivedAt: input?.archived ? { not: null } : null },
        orderBy: { name: "asc" },
      }),
      ctx.db.expense.groupBy({
        by: ["supplierId", "currency"],
        where: {
          organizationId: ctx.orgId,
          deletedAt: null,
          status: { not: "CANCELLED" },
          supplierId: { not: null },
          expenseDate: { gte: startOfYear() },
        },
        _sum: { amount: true },
      }),
      ctx.db.expense.groupBy({
        by: ["supplierId"],
        where: { organizationId: ctx.orgId, deletedAt: null, supplierId: { not: null } },
        _count: { _all: true },
        _max: { expenseDate: true },
      }),
      activeSuppliers(ctx.orgId),
    ]);
    const limit = PLAN_LIMITS[ctx.member.organization.plan].suppliers;
    return {
      usage: { active, limit: Number.isFinite(limit) ? limit : null },
      suppliers: rows.map((s) => {
        const counts = all.find((a) => a.supplierId === s.id);
        return {
          ...s,
          thisYear: year
            .filter((y) => y.supplierId === s.id)
            .map((y) => ({ currency: y.currency, total: Number(y._sum.amount ?? 0) }))
            .sort((a, b) => b.total - a.total),
          expenses: counts?._count._all ?? 0,
          lastExpense: counts?._max.expenseDate ?? null,
        };
      }),
    };
  }),

  /** Names for the expense form's supplier field (active ones only). */
  options: protectedProcedure.query(({ ctx }) =>
    ctx.db.supplier.findMany({
      where: { organizationId: ctx.orgId, archivedAt: null },
      select: { id: true, name: true, defaultCategory: true },
      orderBy: { name: "asc" },
    }),
  ),

  create: managerProcedure.input(fields).mutation(async ({ ctx, input }) => {
    const data = await checked(ctx, input);
    assertSupplierRoom(await activeSuppliers(ctx.orgId), ctx.member.organization.plan, ctx.locale);
    const row = await ctx.db.supplier.create({ data: { ...data, organizationId: ctx.orgId } });
    await audit(ctx.orgId, ctx.member.id, "supplier.created", "supplier", row.id, { name: row.name });
    return row;
  }),

  update: managerProcedure.input(fields.extend({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const { id, ...rest } = input;
    const before = await findOwn(ctx, id);
    const data = await checked(ctx, rest, before.id);
    const row = await ctx.db.supplier.update({ where: { id: before.id }, data });
    await audit(ctx.orgId, ctx.member.id, "supplier.updated", "supplier", row.id, { name: row.name });
    return row;
  }),

  /** Managers: archived suppliers keep their expenses but leave the pickers and the plan count. */
  setArchived: managerProcedure
    .input(z.object({ id: z.string().cuid(), archived: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const before = await findOwn(ctx, input.id);
      if (!input.archived && before.archivedAt) {
        assertSupplierRoom(await activeSuppliers(ctx.orgId), ctx.member.organization.plan, ctx.locale);
      }
      await ctx.db.supplier.update({ where: { id: before.id }, data: { archivedAt: input.archived ? new Date() : null } });
      await audit(ctx.orgId, ctx.member.id, input.archived ? "supplier.archived" : "supplier.restored", "supplier", before.id);
      return { id: before.id };
    }),

  /** Admins, and only for a supplier with no expenses: otherwise archive it. */
  remove: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    const used = await ctx.db.expense.count({ where: { supplierId: before.id, deletedAt: null } });
    if (used) throw new TRPCError({ code: "PRECONDITION_FAILED", message: msgIn(ctx.locale, "supplierHasExpenses", { count: used }) });
    await ctx.db.supplier.delete({ where: { id: before.id } });
    await audit(ctx.orgId, ctx.member.id, "supplier.deleted", "supplier", before.id, { name: before.name });
    return { id: before.id };
  }),
});
