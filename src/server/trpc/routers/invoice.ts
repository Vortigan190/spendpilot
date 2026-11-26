import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { hasFeature } from "@/lib/plans";
import { deleteFile, storageAvailable } from "@/server/invoices/storage";
import { claudeConfigured } from "@/server/lib/env";
import { audit } from "@/server/services/subscriptions";
import { editorProcedure, protectedProcedure, router } from "../trpc";
import { serverMsg } from "@/server/lib/server-messages";

const invoiceSelect = {
  id: true,
  fileName: true,
  fileSize: true,
  mimeType: true,
  invoiceDate: true,
  amount: true,
  currency: true,
  extractedText: true,
  createdAt: true,
  subscription: { select: { id: true, name: true } },
} as const;

export const invoiceRouter = router({
  /** What the page can offer: upload needs Pro and somewhere to store files. */
  status: protectedProcedure.query(({ ctx }) => ({
    canUpload: hasFeature(ctx.member.organization.plan, "invoiceStorage"),
    storage: storageAvailable(),
    reader: claudeConfigured(),
  })),

  list: protectedProcedure
    .input(z.object({ subscriptionId: z.string().cuid().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db.invoice.findMany({
        where: { organizationId: ctx.orgId, ...(input?.subscriptionId && { subscriptionId: input.subscriptionId }) },
        select: invoiceSelect,
        orderBy: [{ invoiceDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        take: 500,
      });
      return rows.map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount), vendor: r.extractedText }));
    }),

  update: editorProcedure
    .input(
      z.object({
        id: z.string().cuid(),
        subscriptionId: z.string().cuid().nullable().optional(),
        invoiceDate: z.coerce.date().nullable().optional(),
        amount: z.number().nonnegative().max(10_000_000).nullable().optional(),
        currency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const invoice = await ctx.db.invoice.findFirst({ where: { id, organizationId: ctx.orgId }, select: { id: true } });
      if (!invoice) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("invoiceNotFound") });
      if (data.subscriptionId) {
        const sub = await ctx.db.saasSubscription.findFirst({
          where: { id: data.subscriptionId, organizationId: ctx.orgId },
          select: { id: true },
        });
        if (!sub) throw new TRPCError({ code: "BAD_REQUEST", message: await serverMsg("subNotInWorkspace") });
      }
      await ctx.db.invoice.update({ where: { id }, data });
      await audit(ctx.orgId, ctx.member.id, "invoice.updated", "invoice", id, data);
      return { ok: true };
    }),

  delete: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const invoice = await ctx.db.invoice.findFirst({
      where: { id: input.id, organizationId: ctx.orgId },
      select: { id: true, fileUrl: true, fileName: true },
    });
    if (!invoice) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("invoiceNotFound") });
    await ctx.db.invoice.delete({ where: { id: invoice.id } });
    // The row goes first: a file left behind is harmless, a row pointing at nothing is not.
    await deleteFile(invoice.fileUrl).catch((err) =>
      console.warn("[invoices] file not deleted:", err instanceof Error ? err.message : err),
    );
    await audit(ctx.orgId, ctx.member.id, "invoice.deleted", "invoice", invoice.id, { fileName: invoice.fileName });
    return { ok: true };
  }),
});
