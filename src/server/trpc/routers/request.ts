import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertFeature } from "@/server/billing/entitlements";
import { msgIn } from "@/server/lib/server-messages";
import { canDecide, canMarkPurchased, canWithdraw, REQUEST_CADENCES, shownStatus, totals } from "@/server/requests/rules";
import { audit } from "@/server/services/subscriptions";
import { protectedProcedure, router, type Context } from "../trpc";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

/** A calendar day sent as "YYYY-MM-DD". */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((s) => new Date(`${s}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()));

const fields = z.object({
  title: z.string().trim().min(1).max(120),
  vendor: optionalText(120),
  reason: optionalText(1000),
  amount: z.number().positive().max(10_000_000).multipleOf(0.01),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((v) => v.toUpperCase())
    .default("EUR"),
  cadence: z.enum(REQUEST_CADENCES),
  neededBy: day.nullable().optional(),
  departmentId: z.string().cuid().nullable().optional(),
});

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

async function findRequest(ctx: Ctx, id: string) {
  const row = await ctx.db.purchaseRequest.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "requestNotFound") });
  return row;
}

const forbidden = (ctx: Ctx, key: string) => new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, key) });

/**
 * Purchase requests (Starter and up). Everyone in the workspace sees them and
 * can ask, viewers included: asking changes nothing that is tracked. Who
 * decides is in src/server/requests/rules.ts.
 */
export const requestRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    assertFeature(ctx.member.organization.plan, "requests", ctx.locale);
    const rows = await ctx.db.purchaseRequest.findMany({
      where: { organizationId: ctx.orgId },
      include: { department: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    const requests = rows.map((r) => {
      const like = { status: r.status, purchasedAt: r.purchasedAt, requesterId: r.requesterId };
      return {
        id: r.id,
        title: r.title,
        vendor: r.vendor,
        reason: r.reason,
        amount: Number(r.amount),
        currency: r.currency,
        cadence: r.cadence,
        neededBy: r.neededBy,
        departmentName: r.department?.name ?? null,
        status: shownStatus(r),
        requesterName: r.requesterName,
        mine: r.requesterId === ctx.member.id,
        createdAt: r.createdAt,
        decidedByName: r.decidedByName,
        decidedAt: r.decidedAt,
        decisionNote: r.decisionNote,
        purchasedAt: r.purchasedAt,
        // What I may do with it, worked out here so the page and the server never disagree.
        can: {
          decide: canDecide(ctx.member.role, ctx.member.id, like),
          withdraw: canWithdraw(ctx.member.role, ctx.member.id, like),
          markPurchased: canMarkPurchased(ctx.member.role, ctx.member.id, like),
        },
      };
    });
    return {
      requests,
      totals: totals(rows.map((r) => ({ status: r.status, purchasedAt: r.purchasedAt, amount: Number(r.amount), currency: r.currency, cadence: r.cadence }))),
    };
  }),

  create: protectedProcedure.input(fields).mutation(async ({ ctx, input }) => {
    assertFeature(ctx.member.organization.plan, "requests", ctx.locale);
    if (input.departmentId) {
      const department = await ctx.db.department.findFirst({ where: { id: input.departmentId, organizationId: ctx.orgId }, select: { id: true } });
      if (!department) throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "requestDepartment") });
    }
    const row = await ctx.db.purchaseRequest.create({
      data: {
        organizationId: ctx.orgId,
        requesterId: ctx.member.id,
        requesterName: ctx.member.name ?? ctx.member.email,
        title: input.title,
        vendor: input.vendor,
        reason: input.reason,
        amount: input.amount,
        currency: input.currency,
        cadence: input.cadence,
        neededBy: input.neededBy ?? null,
        departmentId: input.departmentId ?? null,
      },
    });
    await audit(ctx.orgId, ctx.member.id, "request.created", "purchaseRequest", row.id, { name: row.title, amount: input.amount, currency: input.currency });
    return { id: row.id };
  }),

  decide: protectedProcedure
    .input(z.object({ id: z.string().cuid(), decision: z.enum(["APPROVED", "REJECTED"]), note: optionalText(500) }))
    .mutation(async ({ ctx, input }) => {
      assertFeature(ctx.member.organization.plan, "requests", ctx.locale);
      const row = await findRequest(ctx, input.id);
      if (!canDecide(ctx.member.role, ctx.member.id, row)) {
        throw forbidden(ctx, row.status !== "PENDING" ? "requestDecided" : row.requesterId === ctx.member.id ? "requestOwn" : "managersOnly");
      }
      // Only while it still waits: two people deciding at once can't both win.
      const done = await ctx.db.purchaseRequest.updateMany({
        where: { id: row.id, status: "PENDING" },
        data: { status: input.decision, decidedById: ctx.member.id, decidedByName: ctx.member.name ?? ctx.member.email, decidedAt: new Date(), decisionNote: input.note },
      });
      if (done.count === 0) throw forbidden(ctx, "requestDecided");
      await audit(ctx.orgId, ctx.member.id, input.decision === "APPROVED" ? "request.approved" : "request.rejected", "purchaseRequest", row.id, { name: row.title });
      return { ok: true };
    }),

  /** Taken back by whoever asked (or an admin), while nobody has decided. */
  cancel: protectedProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    assertFeature(ctx.member.organization.plan, "requests", ctx.locale);
    const row = await findRequest(ctx, input.id);
    if (!canWithdraw(ctx.member.role, ctx.member.id, row)) throw forbidden(ctx, row.status !== "PENDING" ? "requestDecided" : "requestNotYours");
    const done = await ctx.db.purchaseRequest.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "CANCELLED" } });
    if (done.count === 0) throw forbidden(ctx, "requestDecided");
    await audit(ctx.orgId, ctx.member.id, "request.cancelled", "purchaseRequest", row.id, { name: row.title });
    return { ok: true };
  }),

  /** Approved and now bought: it leaves the list of things to do. */
  markPurchased: protectedProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    assertFeature(ctx.member.organization.plan, "requests", ctx.locale);
    const row = await findRequest(ctx, input.id);
    if (!canMarkPurchased(ctx.member.role, ctx.member.id, row)) throw forbidden(ctx, "requestNotApproved");
    await ctx.db.purchaseRequest.updateMany({ where: { id: row.id, status: "APPROVED", purchasedAt: null }, data: { purchasedAt: new Date() } });
    await audit(ctx.orgId, ctx.member.id, "request.purchased", "purchaseRequest", row.id, { name: row.title });
    return { ok: true };
  }),
});
