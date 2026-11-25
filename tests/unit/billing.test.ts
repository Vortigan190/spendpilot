import { describe, expect, it } from "vitest";
import { hasFeature, isUpgrade, overLimits, requiredPlan, upgradeMessage } from "@/lib/plans";
import { billingStateFrom, planFromLookupKey, type SubscriptionLike } from "@/server/billing/mapping";

describe("plans", () => {
  it("matches the pricing table", () => {
    expect(hasFeature("FREE", "emailScanner")).toBe(false);
    expect(hasFeature("STARTER", "emailScanner")).toBe(true);
    expect(hasFeature("STARTER", "invoiceStorage")).toBe(false);
    expect(hasFeature("PRO", "invoiceStorage")).toBe(true);
  });

  it("names the cheapest plan that unlocks a feature", () => {
    expect(requiredPlan("healthScore")).toBe("STARTER");
    expect(requiredPlan("api")).toBe("PRO");
    expect(upgradeMessage("emailScanner")).toBe("The email scanner is on the Starter and Pro plans.");
    expect(upgradeMessage("reports")).toBe("Monthly reporting is on the Pro plan.");
    expect(upgradeMessage("renewalAlerts")).toBe("Renewal alerts are on the Starter and Pro plans.");
  });

  it("orders plans", () => {
    expect(isUpgrade("FREE", "STARTER")).toBe(true);
    expect(isUpgrade("PRO", "STARTER")).toBe(false);
  });

  it("reports what a downgrade would exceed", () => {
    expect(overLimits("FREE", { subscriptions: 33, users: 4 })).toEqual({ subscriptions: true, users: true });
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
    expect(planFromLookupKey("spendpilot_starter_monthly")).toEqual({ plan: "STARTER", interval: "month" });
    expect(planFromLookupKey("something_else")).toBeNull();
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

  it("falls back to Free when the subscription ends or never got paid", () => {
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
