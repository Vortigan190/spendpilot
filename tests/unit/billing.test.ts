import { describe, expect, it } from "vitest";
import {
  hasFeature,
  isUpgrade,
  needsPlan,
  overLimits,
  PLAN_LIMITS,
  planName,
  plansWith,
  requiredPlan,
  upgradeMessage,
} from "@/lib/plans";
import { PLANS } from "@/lib/pricing";
import { billingStateFrom, LOOKUP_KEYS, planFromLookupKey, PRICE_CURRENCY, type SubscriptionLike } from "@/server/billing/mapping";

describe("plans", () => {
  it("matches the pricing table", () => {
    expect(hasFeature("FREE", "emailScanner")).toBe(false);
    expect(hasFeature("SOLO", "emailScanner")).toBe(false);
    expect(hasFeature("STARTER", "emailScanner")).toBe(true);
    expect(hasFeature("STARTER", "invoiceStorage")).toBe(false);
    expect(hasFeature("PRO", "invoiceStorage")).toBe(true);
    expect(hasFeature("ULTRA", "slack")).toBe(true);
  });

  it("has no free plan: Solo is $9 for one person, Ultra has no seat cap", () => {
    expect(PLANS.map((p) => [p.key, p.monthly, p.annual])).toEqual([
      ["SOLO", 9, 90],
      ["STARTER", 19, 190],
      ["PRO", 29, 290],
    ]);
    expect(PLAN_LIMITS.SOLO).toEqual({
      subscriptions: 5,
      users: 1,
      expensesPerMonth: 100,
      suppliers: 25,
      budgets: 3,
      aiQuestionsPerMonth: 20,
      auditLogDays: 0,
    });
    expect(PLAN_LIMITS.ULTRA.users).toBe(Infinity);
  });

  it("keeps the forecast and the activity log for Starter and up, as the spec's plan table says", () => {
    expect(hasFeature("SOLO", "forecast")).toBe(false);
    expect(hasFeature("STARTER", "forecast")).toBe(true);
    expect(hasFeature("PRO", "auditLog")).toBe(true);
    expect([PLAN_LIMITS.SOLO.auditLogDays, PLAN_LIMITS.STARTER.auditLogDays, PLAN_LIMITS.PRO.auditLogDays]).toEqual([0, 90, 365]);
    expect(PLAN_LIMITS.FREE.subscriptions).toBe(0);
  });

  it("asks only a workspace without a paid plan to choose one", () => {
    expect(needsPlan("FREE")).toBe(true);
    for (const p of ["SOLO", "STARTER", "PRO", "ULTRA"] as const) expect(needsPlan(p)).toBe(false);
    expect(planName("FREE")).toBe("No plan");
    expect(planName("SOLO")).toBe("Solo");
  });

  it("lists the plans a cron job should visit", () => {
    expect(plansWith("renewalAlerts")).toEqual(["STARTER", "PRO", "ULTRA"]);
    expect(plansWith("emailScanner")).not.toContain("SOLO");
  });

  it("names the cheapest plan that unlocks a feature", () => {
    expect(requiredPlan("healthScore")).toBe("STARTER");
    expect(requiredPlan("api")).toBe("PRO");
    expect(upgradeMessage("emailScanner")).toBe("The email scanner is on the Starter and Pro plans.");
    expect(upgradeMessage("reports")).toBe("Monthly reporting is on the Pro plan.");
    expect(upgradeMessage("renewalAlerts")).toBe("Renewal alerts are on the Starter and Pro plans.");
  });

  it("orders plans", () => {
    expect(isUpgrade("FREE", "SOLO")).toBe(true);
    expect(isUpgrade("SOLO", "STARTER")).toBe(true);
    expect(isUpgrade("PRO", "STARTER")).toBe(false);
    expect(isUpgrade("PRO", "ULTRA")).toBe(true);
  });

  it("reports what a downgrade would exceed", () => {
    expect(overLimits("SOLO", { subscriptions: 33, users: 4 })).toEqual({ subscriptions: true, users: true });
    expect(overLimits("STARTER", { subscriptions: 33, users: 4 })).toEqual({ subscriptions: false, users: false });
  });
});

const sub = (over: Partial<SubscriptionLike> & { lookupKey?: string | null; priceId?: string } = {}): SubscriptionLike => ({
  id: "sub_123",
  status: "active",
  cancel_at_period_end: false,
  items: {
    data: [
      {
        current_period_end: 1_798_761_600, // 2027-01-01T00:00:00Z
        price: {
          id: over.priceId ?? "price_abc",
          lookup_key: over.lookupKey === undefined ? "spendpilot_pro_annual" : over.lookupKey,
          recurring: { interval: "year" },
        },
      },
    ],
  },
  ...over,
});

describe("billing mapping", () => {
  it("reads plan and interval from the price lookup key", () => {
    expect(planFromLookupKey("spendpilot_starter_monthly_eur")).toEqual({ plan: "STARTER", interval: "month" });
    expect(planFromLookupKey("spendpilot_solo_annual_eur")).toEqual({ plan: "SOLO", interval: "year" });
    expect(planFromLookupKey("something_else")).toBeNull();
  });

  it("sells every plan in euro, and still recognises a price from before the euro keys", () => {
    expect(PRICE_CURRENCY).toBe("eur");
    for (const keys of Object.values(LOOKUP_KEYS)) {
      for (const key of Object.values(keys)) expect(key.endsWith("_eur")).toBe(true);
    }
    expect(planFromLookupKey("spendpilot_pro_annual")).toEqual({ plan: "PRO", interval: "year" });
    expect(planFromLookupKey("spendpilot_solo_monthly")).toEqual({ plan: "SOLO", interval: "month" });
  });

  it("maps an active subscription to its plan, period end and id", () => {
    expect(billingStateFrom(sub())).toEqual({
      plan: "PRO",
      billingInterval: "year",
      billingStatus: "active",
      currentPeriodEnd: new Date("2027-01-01T00:00:00Z"),
      cancelAtPeriodEnd: false,
      stripeSubscriptionId: "sub_123",
    });
  });

  it("keeps paid features while a payment is retried", () => {
    expect(billingStateFrom(sub({ status: "past_due" })).plan).toBe("PRO");
  });

  it("falls back to no plan when the subscription ends or never got paid", () => {
    for (const status of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"]) {
      expect(billingStateFrom(sub({ status })).plan).toBe("FREE");
    }
    expect(billingStateFrom(sub({ status: "canceled" })).stripeSubscriptionId).toBeNull();
  });

  it("recognizes prices configured by ID when there is no lookup key", () => {
    const s = sub({ lookupKey: null, priceId: "price_starter_env" });
    expect(billingStateFrom(s, { price_starter_env: "STARTER" }).plan).toBe("STARTER");
    expect(billingStateFrom(s).plan).toBe("FREE"); // unknown price: never grant a plan by accident
  });

  it("surfaces a scheduled cancellation", () => {
    expect(billingStateFrom(sub({ cancel_at_period_end: true })).cancelAtPeriodEnd).toBe(true);
  });
});
