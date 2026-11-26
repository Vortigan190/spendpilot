import { describe, expect, it } from "vitest";
import { comparePrices, priceIncreaseAlert, trustAutoUpdate } from "@/server/services/price-change";

import type { BillingCycle } from "@/types";

const p = (amount: number, billingCycle: BillingCycle = "MONTHLY", currency = "USD") => ({
  amount,
  currency,
  billingCycle,
});

describe("comparePrices", () => {
  it("reports a rise with its monthly cost and share", () => {
    const c = comparePrices(p(100), p(120))!;
    expect(c.direction).toBe("up");
    expect(c.deltaMonthly).toBe(20);
    expect(Math.round(c.ratio * 100)).toBe(20);
    expect(c.severity).toBe("WARNING");
  });

  it("reports a drop too", () => {
    const c = comparePrices(p(120), p(100))!;
    expect(c.direction).toBe("down");
    expect(c.deltaMonthly).toBe(20);
  });

  it("compares monthly equivalents, so switching to annual billing isn't a 12x rise", () => {
    expect(comparePrices(p(100, "MONTHLY"), p(1200, "ANNUAL"))).toBeNull();
    const cheaper = comparePrices(p(100, "MONTHLY"), p(1000, "ANNUAL"))!;
    expect(cheaper.direction).toBe("down");
    expect(cheaper.monthlyAfter).toBe(83.33);
  });

  it("ignores rounding, tax and exchange-rate noise", () => {
    expect(comparePrices(p(100), p(100.4))).toBeNull(); // under 0.5 and under 2%
    expect(comparePrices(p(10), p(10.1))).toBeNull();
    expect(comparePrices(p(10), p(12))).not.toBeNull(); // 20%: real
  });

  it("says nothing when the two prices can't be compared", () => {
    expect(comparePrices(p(100, "MONTHLY", "USD"), p(100, "MONTHLY", "EUR"))).toBeNull();
    expect(comparePrices(p(100, "ONE_TIME"), p(200, "ONE_TIME"))).toBeNull();
    expect(comparePrices(p(0), p(50))).toBeNull();
  });

  it("gets louder as the rise gets bigger", () => {
    expect(comparePrices(p(100), p(105))!.severity).toBe("INFO");
    expect(comparePrices(p(100), p(115))!.severity).toBe("WARNING");
    expect(comparePrices(p(100), p(160))!.severity).toBe("CRITICAL");
    expect(comparePrices(p(1000), p(1120))!.severity).toBe("CRITICAL"); // +$120/mo, only 12%
  });
});

describe("trustAutoUpdate", () => {
  const change = comparePrices(p(100), p(120))!;

  it("takes a confident receipt, not a doubtful one", () => {
    expect(trustAutoUpdate(change, 0.9)).toBe(true);
    expect(trustAutoUpdate(change, 0.75)).toBe(true);
    expect(trustAutoUpdate(change, 0.6)).toBe(false);
    expect(trustAutoUpdate(change, null)).toBe(false);
  });

  it("never takes an absurd jump, however confident", () => {
    expect(trustAutoUpdate(comparePrices(p(10), p(900))!, 1)).toBe(false);
  });
});

describe("priceIncreaseAlert", () => {
  const sub = { id: "sub_1", name: "Slack" };
  const detectedAt = new Date("2026-11-26T10:00:00Z");

  it("says what changed, what it costs a year, and whether we updated the price", () => {
    const before = p(100);
    const after = p(120);
    const alert = priceIncreaseAlert(sub, before, after, comparePrices(before, after)!, {
      detectedAt,
      source: "receipt",
      tracked: true,
    });
    expect(alert.title).toBe("Slack went up 20%: $100.00 → $120.00");
    expect(alert.message).toContain("$20.00 more a month, $240 a year");
    expect(alert.message).toContain("tracked price now matches");
    expect(alert.dedupeKey).toBe("price:sub_1:2026-11-26:120USD");
  });

  it("asks the person to check when we left the price alone", () => {
    const before = p(100);
    const after = p(120);
    const alert = priceIncreaseAlert(sub, before, after, comparePrices(before, after)!, {
      detectedAt,
      source: "receipt",
      tracked: false,
    });
    expect(alert.message).toContain("tracked price is unchanged");
  });
});
