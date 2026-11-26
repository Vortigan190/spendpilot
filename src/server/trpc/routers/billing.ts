import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { SELF_SERVE_PLANS } from "@/lib/plans";
import { canManageBilling } from "@/server/auth/permissions";
import { createCheckoutUrl, createPortalUrl, stripeConfigured } from "@/server/billing/stripe";
import { demoMode } from "@/server/lib/env";
import { audit } from "@/server/services/subscriptions";
import { protectedProcedure, router, type Context } from "../trpc";
import { msgIn, serverMsg } from "@/server/lib/server-messages";

const ownerProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!canManageBilling(ctx.member.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "ownerOnlyBilling") });
  }
  return next();
});

/** Switching plans without paying: demo sign-in only, and only until Stripe is set up. */
const demoPlans = () => demoMode() && !stripeConfigured();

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
      demoPlans: demoPlans(),
      canManage: canManageBilling(ctx.member.role),
      usage: await usage(ctx.db, ctx.orgId),
    };
  }),

  /** New subscription: Stripe Checkout. Already subscribed: the portal handles plan changes. */
  checkout: ownerProcedure
    .input(
      z.object({
        plan: z.enum(SELF_SERVE_PLANS),
        interval: z.enum(["month", "year"]),
        returnTo: z.enum(["choose-plan", "billing"]).default("billing"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!stripeConfigured()) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: await serverMsg("stripeMissingKey") });
      }
      const org = await ctx.db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
      if (org.stripeSubscriptionId && org.stripeCustomerId) {
        return { url: await createPortalUrl(org.stripeCustomerId) };
      }
      return { url: await createCheckoutUrl(org, ctx.member.email, input.plan, input.interval, input.returnTo) };
    }),

  portal: ownerProcedure.mutation(async ({ ctx }) => {
    if (!stripeConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: await serverMsg("stripeMissing") });
    const org = await ctx.db.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
    if (!org.stripeCustomerId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: await serverMsg("noBillingAccount") });
    return { url: await createPortalUrl(org.stripeCustomerId) };
  }),

  /** DEMO sign-in only: switch plan without paying, to try plan limits. Off with real accounts or Stripe. */
  demoSetPlan: ownerProcedure
    .input(z.object({ plan: z.enum(["FREE", ...SELF_SERVE_PLANS]) }))
    .mutation(async ({ ctx, input }) => {
      if (!demoPlans()) {
        throw new TRPCError({ code: "FORBIDDEN", message: await serverMsg("plansViaCheckout") });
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
