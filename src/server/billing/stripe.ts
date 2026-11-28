import "server-only";
import Stripe from "stripe";
import { SELF_SERVE_PLANS } from "@/lib/plans";
import { PLANS } from "@/lib/pricing";
import { db } from "@/server/lib/db";
import { env } from "@/server/lib/env";
import { audit } from "@/server/services/subscriptions";
import { billingStateFrom, LOOKUP_KEYS, PRICE_CURRENCY, type Interval, type PaidPlan } from "./mapping";

// Stripe billing (spec §2.1 "Pagamenti"). The SDK pins API version
// 2026-11-18, which mapping.ts is written against.

export const stripeConfigured = () => !!env.STRIPE_SECRET_KEY;

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  return (client ??= new Stripe(env.STRIPE_SECRET_KEY));
}

const ENV_PRICES: Record<PaidPlan, Record<Interval, string | undefined>> = {
  SOLO: { month: undefined, year: undefined },
  STARTER: { month: env.STRIPE_STARTER_PRICE_ID, year: env.STRIPE_STARTER_ANNUAL_PRICE_ID },
  PRO: { month: env.STRIPE_PRO_PRICE_ID, year: env.STRIPE_PRO_ANNUAL_PRICE_ID },
};

/** Price IDs set in .env, mapped back to their plan (for the webhook sync). */
export function envPriceIds(): Record<string, PaidPlan> {
  const out: Record<string, PaidPlan> = {};
  for (const plan of SELF_SERVE_PLANS) {
    for (const id of Object.values(ENV_PRICES[plan])) if (id) out[id] = plan;
  }
  return out;
}

async function findPrice(lookupKey: string): Promise<Stripe.Price | undefined> {
  const { data } = await stripe().prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  return data[0];
}

/**
 * The plan's price, found by lookup key. The first time, the product and price
 * are created from src/lib/pricing.ts, so a new Stripe account needs no setup
 * script and the amounts live in one place.
 */
async function ensurePrice(plan: PaidPlan, interval: Interval): Promise<Stripe.Price> {
  const lookupKey = LOOKUP_KEYS[plan][interval];
  const found = await findPrice(lookupKey);
  if (found) return found;

  const def = PLANS.find((p) => p.key === plan);
  if (!def) throw new Error(`No pricing for ${plan}`);
  const siblings = await stripe().prices.list({ lookup_keys: Object.values(LOOKUP_KEYS[plan]), limit: 2 });
  const existingProduct = siblings.data[0]?.product;
  const product =
    typeof existingProduct === "string"
      ? existingProduct
      : (existingProduct?.id ??
        (
          await stripe().products.create(
            { name: `SpendPilot ${def.name}`, metadata: { plan: plan.toLowerCase() } },
            { idempotencyKey: `product:${plan}:v1` },
          )
        ).id);
  try {
    return await stripe().prices.create(
      {
        product,
        currency: PRICE_CURRENCY,
        unit_amount: (interval === "month" ? def.monthly : def.annual) * 100,
        recurring: { interval },
        lookup_key: lookupKey,
        metadata: { plan: plan.toLowerCase() },
      },
      { idempotencyKey: `price:${lookupKey}:v1` },
    );
  } catch (err) {
    // A parallel request created it first (lookup keys are unique): use that one.
    const again = await findPrice(lookupKey);
    if (again) return again;
    throw err;
  }
}

async function priceIdFor(plan: PaidPlan, interval: Interval): Promise<string> {
  return ENV_PRICES[plan][interval] ?? (await ensurePrice(plan, interval)).id;
}

let portalConfigId: string | null = null;

/**
 * Customer portal settings, created through the API so nothing has to be set
 * up by hand in the Stripe dashboard: switch between the three plans (monthly
 * or annual), update the card, see invoices, cancel at the end of the period.
 */
async function portalConfiguration(): Promise<string> {
  if (portalConfigId) return portalConfigId;
  const prices = await Promise.all(
    SELF_SERVE_PLANS.flatMap((plan) => (["month", "year"] as const).map((interval) => ensurePrice(plan, interval))),
  );
  const byProduct = new Map<string, string[]>();
  for (const price of prices) {
    const product = typeof price.product === "string" ? price.product : price.product.id;
    byProduct.set(product, [...(byProduct.get(product) ?? []), price.id]);
  }
  const features: Stripe.BillingPortal.ConfigurationCreateParams.Features = {
    customer_update: { enabled: true, allowed_updates: ["email", "address", "tax_id"] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end" },
    subscription_update: {
      enabled: true,
      default_allowed_updates: ["price"],
      proration_behavior: "create_prorations",
      products: [...byProduct].map(([product, ids]) => ({ product, prices: ids })),
    },
  };
  const { data } = await stripe().billingPortal.configurations.list({ active: true, limit: 100 });
  const mine = data.find((c) => c.metadata?.spendpilot === "v1");
  const config = mine
    ? await stripe().billingPortal.configurations.update(mine.id, { features })
    : await stripe().billingPortal.configurations.create({
        features,
        business_profile: { headline: "SpendPilot billing" },
        metadata: { spendpilot: "v1" },
      });
  portalConfigId = config.id;
  return config.id;
}

async function ensureCustomer(org: { id: string; name: string; stripeCustomerId: string | null }, email: string) {
  if (org.stripeCustomerId) return org.stripeCustomerId;
  const customer = await stripe().customers.create(
    { name: org.name, email, metadata: { organizationId: org.id } },
    { idempotencyKey: `customer:${org.id}` },
  );
  await db.organization.update({ where: { id: org.id }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}

/** Where Checkout sends the buyer back: the plan picker for a new workspace, Billing otherwise. */
export type CheckoutReturn = "choose-plan" | "billing";

const RETURN_URLS: Record<CheckoutReturn, { success: string; cancel: string }> = {
  // {CHECKOUT_SESSION_ID} lets the page confirm the payment without waiting for the webhook.
  "choose-plan": { success: "/choose-plan?session_id={CHECKOUT_SESSION_ID}", cancel: "/choose-plan?checkout=cancelled" },
  billing: { success: "/settings/billing?checkout=success", cancel: "/settings/billing?checkout=cancelled" },
};

export async function createCheckoutUrl(
  org: { id: string; name: string; stripeCustomerId: string | null },
  ownerEmail: string,
  plan: PaidPlan,
  interval: Interval,
  returnTo: CheckoutReturn = "billing",
): Promise<string> {
  const customer = await ensureCustomer(org, ownerEmail);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: org.id,
    line_items: [{ price: await priceIdFor(plan, interval), quantity: 1 }],
    subscription_data: { metadata: { organizationId: org.id } },
    allow_promotion_codes: true,
    success_url: `${env.NEXT_PUBLIC_APP_URL}${RETURN_URLS[returnTo].success}`,
    cancel_url: `${env.NEXT_PUBLIC_APP_URL}${RETURN_URLS[returnTo].cancel}`,
  });
  if (!session.url) throw new Error("Stripe returned no checkout URL");
  return session.url;
}

/** Stripe-hosted page to change plan, update the card, download invoices or cancel. */
export async function createPortalUrl(customerId: string): Promise<string> {
  const session = await stripe().billingPortal.sessions.create({
    customer: customerId,
    configuration: await portalConfiguration(),
    return_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing`,
  });
  return session.url;
}

/**
 * Back from Checkout: apply the new subscription right away instead of waiting
 * for the webhook. Only for this org's own session. False if not paid (yet).
 */
export async function confirmCheckout(sessionId: string, orgId: string): Promise<boolean> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== orgId || session.status !== "complete") return false;
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!subscriptionId) return false;
  await syncSubscription(subscriptionId);
  return true;
}

/**
 * Re-reads the subscription from Stripe and writes the org's billing fields.
 * Always fetching fresh state makes webhook order and retries irrelevant.
 */
export async function syncSubscription(subscriptionId: string) {
  const sub = await stripe().subscriptions.retrieve(subscriptionId);
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const org = await db.organization.findFirst({
    where: { OR: [{ id: sub.metadata.organizationId ?? "" }, { stripeCustomerId: customerId }] },
    select: { id: true, plan: true },
  });
  if (!org) throw new Error(`No organization for Stripe subscription ${sub.id}`);

  const state = billingStateFrom(sub, envPriceIds());
  await db.organization.update({
    where: { id: org.id },
    data: { ...state, stripeCustomerId: customerId },
  });
  if (state.plan !== org.plan) {
    await audit(org.id, null, "billing.plan_changed", "organization", org.id, {
      from: org.plan,
      to: state.plan,
      stripeStatus: sub.status,
    });
  }
  return state;
}
