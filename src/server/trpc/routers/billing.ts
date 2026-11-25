import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { canManageBilling } from "@/server/auth/permissions";
import { createCheckoutUrl, createPortalUrl, stripeConfigured } from "@/server/billing/stripe";
import { audit } from "@/server/services/subscriptions";
import { protectedProcedure, router, type Context } from "../trpc";

const ownerProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!canManageBilling(ctx.member.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Only the workspace owner can change billing." });
  }
  return next();
});

async function usage(db: Context["db"], orgId: string) {
  const [subscriptions, users] = await Promise.all([
    db.saasSubscription.count({ where: { organizationId: orgId, archivedAt: null } }),
    db.member.count({ where: { organizationId: orgId } }),
  ]);
  return { subscriptions, users };
}

export const billingRouter = router({
  status: protectedProcedure.query(async ({ ctx }) => {
    const org = await ctx.db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
    return {
      plan: org.plan,
      billingInterval: org.billingInterval,
      billingStatus: org.billingStatus,
      currentPeriodEnd: org.currentPeriodEnd,
      cancelAtPeriodEnd: org.cancelAtPeriodEnd,
      hasStripeCustomer: !!org.stripeCustomerId,
      hasStripeSubscription: !!org.stripeSubscriptionId,
      stripeConfigured: stripeConfigured(),
      canManage: canManageBilling(ctx.member.role),
      usage: await usage(ctx.db, ctx.orgId),
    };
  }),

  /** New subscription: Stripe Checkout. Already subscribed: the portal handles plan changes. */
  checkout: ownerProcedure
    .input(z.object({ plan: z.enum(["STARTER", "PRO"]), interval: z.enum(["month", "year"]) }))
    .mutation(async ({ ctx, input }) => {
      if (!stripeConfigured()) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Stripe isn't set up yet: add STRIPE_SECRET_KEY to .env." });
      }
      const org = await ctx.db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
      if (org.stripeSubscriptionId && org.stripeCustomerId) {
        return { url: await createPortalUrl(org.stripeCustomerId) };
      }
      return { url: await createCheckoutUrl(org, ctx.member.email, input.plan, input.interval) };
    }),

  portal: ownerProcedure.mutation(async ({ ctx }) => {
    if (!stripeConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Stripe isn't set up yet." });
    const org = await ctx.db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
    if (!org.stripeCustomerId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No billing account yet. Pick a plan first." });
    return { url: await createPortalUrl(org.stripeCustomerId) };
  }),

  /** DEMO mode only: switch plan without paying, to try plan limits. Disabled once Stripe is set up. */
  demoSetPlan: ownerProcedure
    .input(z.object({ plan: z.enum(["FREE", "STARTER", "PRO"]) }))
    .mutation(async ({ ctx, input }) => {
      if (stripeConfigured()) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Stripe is set up: plans change through checkout." });
      }
      const from = ctx.member.organization.plan;
      await ctx.db.organization.update({ where: { id: ctx.orgId }, data: { plan: input.plan } });
      await audit(ctx.orgId, ctx.member.id, "billing.plan_changed", "organization", ctx.orgId, {
        from,
        to: input.plan,
        demo: true,
      });
      return { plan: input.plan };
    }),
});
