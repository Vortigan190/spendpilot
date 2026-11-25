import "server-only";
import Stripe from "stripe";
import { db } from "@/server/lib/db";
import { env } from "@/server/lib/env";
import { audit } from "@/server/services/subscriptions";
import { billingStateFrom, LOOKUP_KEYS, type Interval, type PaidPlan } from "./mapping";

// Stripe billing (spec §2.1 "Pagamenti"). The SDK pins API version
// 2026-11-18, which mapping.ts is written against.

export const stripeConfigured = () => !!env.STRIPE_SECRET_KEY;

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  return (client ??= new Stripe(env.STRIPE_SECRET_KEY));
}

const ENV_PRICES: Record<PaidPlan, Record<Interval, string | undefined>> = {
  STARTER: { month: env.STRIPE_STARTER_PRICE_ID, year: env.STRIPE_STARTER_ANNUAL_PRICE_ID },
  PRO: { month: env.STRIPE_PRO_PRICE_ID, year: env.STRIPE_PRO_ANNUAL_PRICE_ID },
};

/** Price IDs set in .env, mapped back to their plan (for the webhook sync). */
export function envPriceIds(): Record<string, PaidPlan> {
  const out: Record<string, PaidPlan> = {};
  for (const plan of ["STARTER", "PRO"] as const) {
    for (const id of Object.values(ENV_PRICES[plan])) if (id) out[id] = plan;
  }
  return out;
}

async function priceIdFor(plan: PaidPlan, interval: Interval): Promise<string> {
  const fromEnv = ENV_PRICES[plan][interval];
  if (fromEnv) return fromEnv;
  const { data } = await stripe().prices.list({ lookup_keys: [LOOKUP_KEYS[plan][interval]], active: true, limit: 1 });
  if (!data[0]) throw new Error(`No Stripe price for ${plan} ${interval}. Run: node scripts/stripe-setup.mjs`);
  return data[0].id;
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

export async function createCheckoutUrl(
  org: { id: string; name: string; stripeCustomerId: string | null },
  ownerEmail: string,
  plan: PaidPlan,
  interval: Interval,
): Promise<string> {
  const customer = await ensureCustomer(org, ownerEmail);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: org.id,
    line_items: [{ price: await priceIdFor(plan, interval), quantity: 1 }],
    subscription_data: { metadata: { organizationId: org.id } },
    allow_promotion_codes: true,
    success_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing?checkout=success`,
    cancel_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing?checkout=cancelled`,
  });
  if (!session.url) throw new Error("Stripe returned no checkout URL");
  return session.url;
}

/** Stripe-hosted page to change plan, update the card, download invoices or cancel. */
export async function createPortalUrl(customerId: string): Promise<string> {
  const session = await stripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing`,
  });
  return session.url;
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
