// Stripe ⇄ SpendPilot plan mapping. Pure, so the rules are testable without Stripe.
import { SELF_SERVE_PLANS, type SelfServePlan } from "@/lib/plans";
import type { Plan } from "@/types";

export type Interval = "month" | "year";
/** Plans sold through Stripe (Ultra is set by hand, never by a webhook). */
export type PaidPlan = SelfServePlan;

/**
 * Prices are found by lookup key, so code never hard-codes price IDs. The keys
 * end in `_eur`: the plans are sold in euro, and a key without the suffix is a
 * price from before that was settled (see LEGACY_SUFFIX below).
 */
export const LOOKUP_KEYS: Record<PaidPlan, Record<Interval, string>> = {
  SOLO: { month: "spendpilot_solo_monthly_eur", year: "spendpilot_solo_annual_eur" },
  STARTER: { month: "spendpilot_starter_monthly_eur", year: "spendpilot_starter_annual_eur" },
  PRO: { month: "spendpilot_pro_monthly_eur", year: "spendpilot_pro_annual_eur" },
};

/** The currency every plan is charged in. */
export const PRICE_CURRENCY = "eur";

const LEGACY_SUFFIX = /_eur$/;

/**
 * Which plan a price belongs to. A subscription started on an earlier price
 * (same key, without `_eur`) still maps to its plan, so nobody loses access.
 */
export function planFromLookupKey(key: string | null | undefined): { plan: PaidPlan; interval: Interval } | null {
  if (!key) return null;
  for (const plan of SELF_SERVE_PLANS) {
    for (const interval of ["month", "year"] as const) {
      const current = LOOKUP_KEYS[plan][interval];
      if (current === key || current.replace(LEGACY_SUFFIX, "") === key) return { plan, interval };
    }
  }
  return null;
}

/** The slice of a Stripe subscription this code reads (API 2026-11-18: period end lives on the item). */
export interface SubscriptionLike {
  id: string;
  status: string;
  cancel_at_period_end: boolean;
  items: {
    data: {
      current_period_end: number;
      price: { id: string; lookup_key: string | null; recurring: { interval: string } | null };
    }[];
  };
}

export interface BillingState {
  plan: Plan;
  billingInterval: Interval | null;
  billingStatus: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  stripeSubscriptionId: string | null;
}

/** Statuses that keep paid features on. past_due keeps them while Stripe retries the card. */
const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

/**
 * Org billing fields for a Stripe subscription. `priceIds` maps env-configured
 * price IDs to plans, for accounts that set prices up by hand.
 */
export function billingStateFrom(sub: SubscriptionLike, priceIds: Record<string, PaidPlan> = {}): BillingState {
  const item = sub.items.data[0];
  const fromKey = planFromLookupKey(item?.price.lookup_key);
  const plan = fromKey?.plan ?? (item ? priceIds[item.price.id] : undefined);
  const interval = (fromKey?.interval ?? item?.price.recurring?.interval ?? null) as Interval | null;
  const paid = PAID_STATUSES.has(sub.status) && !!plan;

  return {
    plan: paid ? plan! : "FREE",
    billingInterval: paid ? interval : null,
    billingStatus: sub.status,
    currentPeriodEnd: item ? new Date(item.current_period_end * 1000) : null,
    cancelAtPeriodEnd: paid ? sub.cancel_at_period_end : false,
    stripeSubscriptionId: sub.status === "canceled" || sub.status === "incomplete_expired" ? null : sub.id,
  };
}
