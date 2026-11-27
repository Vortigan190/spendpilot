import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { syncContractAlerts } from "@/server/contracts/alerts";
import { CONTRACT_BILLINGS, termOf, yearlyValue } from "@/server/contracts/rules";
import { EXPENSE_CATEGORIES } from "@/server/expenses/rules";
import { deleteFile } from "@/server/invoices/storage";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { resolveSupplier } from "@/server/suppliers/resolve";
import { adminProcedure, managerProcedure, protectedProcedure, router, type Context } from "../trpc";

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

const fields = z
  .object({
    title: z.string().trim().min(1).max(150),
    supplierName: text(120),
    departmentId: z.string().cuid().nullable().optional(),
    ownerId: z.string().cuid().nullable().optional(),
    reference: text(80),
    category: z.enum(EXPENSE_CATEGORIES),
    amount: z.number().positive().max(1_000_000_000).nullable().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    billing: z.enum(CONTRACT_BILLINGS),
    startDate: day,
    endDate: day.nullable().optional(),
    autoRenew: z.boolean(),
    renewalMonths: z.number().int().min(1).max(120),
    noticeDays: z.number().int().min(0).max(730),
    notes: text(2000),
  })
  .refine((c) => !c.endDate || c.endDate >= c.startDate, { path: ["endDate"] });

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

/** Department and owner must belong to this workspace; the supplier is matched or created. */
async function toData(ctx: Ctx, f: z.infer<typeof fields>) {
  if (f.departmentId) {
    const d = await ctx.db.department.findFirst({ where: { id: f.departmentId, organizationId: ctx.orgId }, select: { id: true } });
    if (!d) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "departmentNotFound") });
  }
  if (f.ownerId) {
    const m = await ctx.db.member.findFirst({ where: { id: f.ownerId, organizationId: ctx.orgId }, select: { id: true } });
    if (!m) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "memberNotFound") });
  }
  const supplierId = await resolveSupplier({ orgId: ctx.orgId, locale: ctx.locale, plan: ctx.member.organization.plan }, f.supplierName ?? null);
  const { supplierName: _typed, ...rest } = f;
  void _typed;
  return {
    ...rest,
    supplierId,
    departmentId: f.departmentId ?? null,
    ownerId: f.ownerId ?? null,
    amount: f.amount ?? null,
    endDate: f.endDate ?? null,
  };
}

async function findOwn(ctx: Ctx, id: string) {
  const row = await ctx.db.contract.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "contractNotFound") });
  return row;
}

export const contractRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.contract.findMany({
      where: { organizationId: ctx.orgId },
      omit: { fileData: true },
      include: {
        supplier: { select: { name: true } },
        department: { select: { name: true } },
        owner: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const now = new Date();
    return rows.map((c) => {
      const amount = c.amount === null ? null : Number(c.amount);
      const like = { ...c, amount };
      return {
        id: c.id,
        title: c.title,
        supplierName: c.supplier?.name ?? null,
        departmentId: c.departmentId,
        departmentName: c.department?.name ?? null,
        ownerId: c.ownerId,
        ownerName: c.owner?.name ?? null,
        reference: c.reference,
        category: c.category,
        amount,
        currency: c.currency,
        billing: c.billing,
        yearly: yearlyValue(like),
        startDate: c.startDate,
        endDate: c.endDate,
        autoRenew: c.autoRenew,
        renewalMonths: c.renewalMonths,
        noticeDays: c.noticeDays,
        cancelledAt: c.cancelledAt,
        notes: c.notes,
        file: c.fileName ? { name: c.fileName, size: c.fileSize } : null,
        term: termOf(like, now),
      };
    });
  }),

  create: managerProcedure.input(fields).mutation(async ({ ctx, input }) => {
    const row = await ctx.db.contract.create({
      data: { ...(await toData(ctx, input)), organizationId: ctx.orgId, createdById: ctx.member.id },
    });
    await audit(ctx.orgId, ctx.member.id, "contract.created", "contract", row.id, { title: row.title });
    await syncContractAlerts(ctx.orgId);
    return { id: row.id };
  }),

  update: managerProcedure.input(fields.and(z.object({ id: z.string().cuid() }))).mutation(async ({ ctx, input }) => {
    const { id, ...rest } = input;
    const before = await findOwn(ctx, id);
    await ctx.db.contract.update({ where: { id: before.id }, data: await toData(ctx, rest) });
    await audit(ctx.orgId, ctx.member.id, "contract.updated", "contract", before.id, { title: rest.title });
    await syncContractAlerts(ctx.orgId);
    return { id: before.id };
  }),

  /** Notice given (or taken back): it won't renew, and ends with its current term. */
  setCancelled: managerProcedure
    .input(z.object({ id: z.string().cuid(), cancelled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const before = await findOwn(ctx, input.id);
      await ctx.db.contract.update({ where: { id: before.id }, data: { cancelledAt: input.cancelled ? new Date() : null } });
      await audit(ctx.orgId, ctx.member.id, input.cancelled ? "contract.notice_given" : "contract.notice_withdrawn", "contract", before.id);
      await syncContractAlerts(ctx.orgId);
      return { id: before.id };
    }),

  removeFile: managerProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    if (before.fileUrl) await deleteFile(before.fileUrl).catch(() => {});
    await ctx.db.contract.update({
      where: { id: before.id },
      data: { fileName: null, fileUrl: null, fileData: null, fileSize: null, mimeType: null },
    });
    await audit(ctx.orgId, ctx.member.id, "contract.file_removed", "contract", before.id);
    return { id: before.id };
  }),

  remove: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const before = await findOwn(ctx, input.id);
    if (before.fileUrl) await deleteFile(before.fileUrl).catch(() => {});
    await ctx.db.contract.delete({ where: { id: before.id } });
    await audit(ctx.orgId, ctx.member.id, "contract.deleted", "contract", before.id, { title: before.title });
    await syncContractAlerts(ctx.orgId);
    return { id: before.id };
  }),
});
