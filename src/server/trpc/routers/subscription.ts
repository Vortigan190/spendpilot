import { TRPCError } from "@trpc/server";
import { needsPlan, planName } from "@/lib/plans";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { PLAN_LIMITS } from "@/server/auth/permissions";
import { assertFeature } from "@/server/billing/entitlements";
import { domainFromUrl, logoUrlFor, lookupVendor } from "@/server/lib/constants";
import { isReviewed } from "@/server/services/health-scorer";
import { recordManualPriceChange } from "@/server/services/price-watch";
import { audit, subscriptionInclude, toDTO } from "@/server/services/subscriptions";
import { bulkAction, subscriptionFilters, subscriptionInput, subscriptionUpdate } from "@/lib/validators";
import { editorProcedure, protectedProcedure, router, type Context } from "../trpc";
import { serverMsg } from "@/server/lib/server-messages";

type Db = Context["db"];

/** Category / owner ids must belong to the caller's organization. */
async function assertRefs(db: Db, orgId: string, refs: { categoryId?: string | null; ownerId?: string | null }) {
  if (refs.categoryId) {
    const ok = await db.category.count({ where: { id: refs.categoryId, organizationId: orgId } });
    if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: await serverMsg("unknownCategory") });
  }
  if (refs.ownerId) {
    const ok = await db.member.count({ where: { id: refs.ownerId, organizationId: orgId } });
    if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: await serverMsg("unknownOwner") });
  }
}

async function findOwned(db: Db, orgId: string, id: string) {
  const sub = await db.saasSubscription.findFirst({ where: { id, organizationId: orgId, archivedAt: null } });
  if (!sub) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("subNotFound") });
  return sub;
}

export const subscriptionRouter = router({
  list: protectedProcedure.input(subscriptionFilters.optional()).query(async ({ ctx, input }) => {
    const where: Prisma.SaasSubscriptionWhereInput = { organizationId: ctx.orgId, archivedAt: null };
    if (input?.search) where.name = { contains: input.search, mode: "insensitive" };
    if (input?.categoryId) where.categoryId = input.categoryId === "none" ? null : input.categoryId;
    if (input?.status) where.status = input.status;
    if (input?.ownerId) where.ownerId = input.ownerId === "none" ? null : input.ownerId;
    const rows = await ctx.db.saasSubscription.findMany({
      where,
      include: subscriptionInclude,
      orderBy: { name: "asc" },
    });
    return rows.map(toDTO);
  }),

  byId: protectedProcedure.input(z.object({ id: z.string().cuid() })).query(async ({ ctx, input }) => {
    const row = await ctx.db.saasSubscription.findFirst({
      where: { id: input.id, organizationId: ctx.orgId, archivedAt: null },
      include: {
        ...subscriptionInclude,
        priceHistory: { orderBy: { detectedAt: "asc" } },
      },
    });
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("subNotFound") });
    const activity = await ctx.db.auditLog.findMany({
      where: { organizationId: ctx.orgId, entityType: "subscription", entityId: row.id },
      include: { member: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    const subscription = toDTO(row);
    return {
      subscription,
      reviewedRecently: isReviewed(subscription, new Date()),
      priceHistory: row.priceHistory.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        currency: p.currency,
        billingCycle: p.billingCycle,
        detectedAt: p.detectedAt,
        source: p.source,
      })),
      activity: activity.map((a) => ({
        id: a.id,
        action: a.action,
        who: a.member?.name ?? "System",
        at: a.createdAt,
      })),
    };
  }),

  create: editorProcedure.input(subscriptionInput).mutation(async ({ ctx, input }) => {
    const limit = PLAN_LIMITS[ctx.member.organization.plan].subscriptions;
    const current = await ctx.db.saasSubscription.count({
      where: { organizationId: ctx.orgId, archivedAt: null },
    });
    if (current >= limit) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: needsPlan(ctx.member.organization.plan)
          ? "Choose a plan to start tracking subscriptions."
          : `The ${planName(ctx.member.organization.plan)} plan tracks up to ${limit} subscriptions. Upgrade to Starter for unlimited.`,
      });
    }
    if (input.ownerId) assertFeature(ctx.member.organization.plan, "teamOwnership", ctx.locale);
    await assertRefs(ctx.db, ctx.orgId, input);

    // Fill gaps from the vendor catalog: website, logo, cancel link, category.
    const vendor = lookupVendor(input.name);
    const website = input.website ?? (vendor ? `https://${vendor.domain}` : null);
    let categoryId = input.categoryId ?? null;
    if (!categoryId && vendor) {
      const cat = await ctx.db.category.findFirst({
        where: { organizationId: ctx.orgId, name: vendor.category },
      });
      categoryId = cat?.id ?? null;
    }

    const sub = await ctx.db.saasSubscription.create({
      data: {
        ...input,
        categoryId,
        website,
        logoUrl: logoUrlFor(vendor?.domain ?? domainFromUrl(website)),
        cancellationUrl: input.cancellationUrl ?? vendor?.cancellationUrl ?? null,
        organizationId: ctx.orgId,
        cancelledAt: input.status === "CANCELLED" ? new Date() : null,
        priceHistory: {
          create: {
            amount: input.amount,
            currency: input.currency,
            billingCycle: input.billingCycle,
            source: "manual",
          },
        },
      },
      include: subscriptionInclude,
    });
    await audit(ctx.orgId, ctx.member.id, "subscription.created", "subscription", sub.id, {
      name: sub.name,
    });
    return toDTO(sub);
  }),

  update: editorProcedure.input(subscriptionUpdate).mutation(async ({ ctx, input }) => {
    const before = await findOwned(ctx.db, ctx.orgId, input.id);
    const data = input.data;
    if (data.ownerId !== undefined && (data.ownerId ?? null) !== before.ownerId) {
      assertFeature(ctx.member.organization.plan, "teamOwnership", ctx.locale);
    }
    await assertRefs(ctx.db, ctx.orgId, data);

    const priceChanged =
      (data.amount !== undefined && Number(before.amount) !== data.amount) ||
      (data.billingCycle !== undefined && before.billingCycle !== data.billingCycle);

    const extra: Prisma.SaasSubscriptionUncheckedUpdateInput = {};
    if (data.status && data.status !== before.status) {
      extra.cancelledAt = data.status === "CANCELLED" ? new Date() : null;
    }
    if (data.website !== undefined && !before.logoUrl) {
      extra.logoUrl = logoUrlFor(domainFromUrl(data.website));
    }

    const sub = await ctx.db.saasSubscription.update({
      where: { id: before.id },
      data: {
        ...data,
        ...extra,
      },
      include: subscriptionInclude,
    });
    await audit(ctx.orgId, ctx.member.id, "subscription.updated", "subscription", sub.id, {
      fields: Object.keys(data),
    });
    if (priceChanged) {
      // Records the new price and raises the alert when it went up.
      await recordManualPriceChange(
        ctx.orgId,
        ctx.member.organization.plan,
        ctx.member.id,
        { id: sub.id, name: sub.name, amount: Number(sub.amount), currency: sub.currency, billingCycle: sub.billingCycle },
        { amount: Number(before.amount), currency: before.currency, billingCycle: before.billingCycle },
        { amount: Number(sub.amount), currency: sub.currency, billingCycle: sub.billingCycle },
      );
    }
    return toDTO(sub);
  }),

  archive: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const sub = await findOwned(ctx.db, ctx.orgId, input.id);
    await ctx.db.saasSubscription.update({ where: { id: sub.id }, data: { archivedAt: new Date() } });
    await audit(ctx.orgId, ctx.member.id, "subscription.archived", "subscription", sub.id, { name: sub.name });
    return { id: sub.id };
  }),

  markReviewed: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const sub = await findOwned(ctx.db, ctx.orgId, input.id);
    await ctx.db.saasSubscription.update({ where: { id: sub.id }, data: { reviewedAt: new Date() } });
    await audit(ctx.orgId, ctx.member.id, "subscription.reviewed", "subscription", sub.id);
    return { id: sub.id };
  }),

  bulk: editorProcedure.input(bulkAction).mutation(async ({ ctx, input }) => {
    const { action } = input;
    let data: Prisma.SaasSubscriptionUncheckedUpdateManyInput;
    switch (action.type) {
      case "archive":
        data = { archivedAt: new Date() };
        break;
      case "categorize":
        await assertRefs(ctx.db, ctx.orgId, { categoryId: action.categoryId });
        data = { categoryId: action.categoryId };
        break;
      case "assignOwner":
        assertFeature(ctx.member.organization.plan, "teamOwnership", ctx.locale);
        await assertRefs(ctx.db, ctx.orgId, { ownerId: action.ownerId });
        data = { ownerId: action.ownerId };
        break;
      case "markReviewed":
        data = { reviewedAt: new Date() };
        break;
    }
    const where = { id: { in: input.ids }, organizationId: ctx.orgId, archivedAt: null };
    const affected = await ctx.db.saasSubscription.findMany({ where, select: { id: true } });
    const res = await ctx.db.saasSubscription.updateMany({ where, data });
    await Promise.all(
      affected.map((a) =>
        audit(ctx.orgId, ctx.member.id, `subscription.bulk.${action.type}`, "subscription", a.id),
      ),
    );
    return { count: res.count };
  }),

  /** Scanner results: confirm imports them, reject hides them for good. */
  resolvePending: editorProcedure
    .input(z.object({ ids: z.array(z.string().cuid()).min(1), accept: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const where = {
        id: { in: input.ids },
        organizationId: ctx.orgId,
        status: "PENDING_REVIEW" as const,
        archivedAt: null,
      };
      const affected = await ctx.db.saasSubscription.findMany({ where, select: { id: true } });
      const res = await ctx.db.saasSubscription.updateMany({
        where,
        data: input.accept ? { status: "ACTIVE" } : { status: "CANCELLED", archivedAt: new Date() },
      });
      const action = input.accept ? "subscription.confirmed" : "subscription.rejected";
      await Promise.all(affected.map((a) => audit(ctx.orgId, ctx.member.id, action, "subscription", a.id)));
      return { count: res.count };
    }),
});
