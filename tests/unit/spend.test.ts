import { describe, expect, it } from "vitest";
import {
  cancelledSavings,
  categoryBreakdown,
  isCountedAt,
  monthOverMonth,
  monthlyTotal,
  spendSeries,
  toMonthly,
  upcomingRenewals,
} from "@/server/services/spend";
import { NOW, daysFromNow, item } from "./fixtures";

describe("toMonthly", () => {
  it("normalizes every billing cycle", () => {
    expect(toMonthly(120, "ANNUAL")).toBe(10);
    expect(toMonthly(30, "QUARTERLY")).toBe(10);
    expect(toMonthly(60, "SEMI_ANNUAL")).toBe(10);
    expect(toMonthly(10, "MONTHLY")).toBe(10);
    expect(toMonthly(500, "ONE_TIME")).toBe(0);
    expect(toMonthly(42, "USAGE_BASED")).toBe(42);
  });

  it("rounds to cents", () => {
    expect(toMonthly(100, "ANNUAL")).toBe(8.33);
  });
});

describe("isCountedAt", () => {
  it("excludes paused and pending-review subscriptions", () => {
    expect(isCountedAt(item({ status: "PAUSED" }), NOW)).toBe(false);
    expect(isCountedAt(item({ status: "PENDING_REVIEW" }), NOW)).toBe(false);
  });

  it("counts a cancelled subscription only before its cancellation date", () => {
    const sub = item({ status: "CANCELLED", cancelledAt: new Date(2026, 9, 10) });
    expect(isCountedAt(sub, new Date(2026, 8, 30))).toBe(true);
    expect(isCountedAt(sub, NOW)).toBe(false);
  });

  it("ignores subscriptions created after the date", () => {
    expect(isCountedAt(item({ createdAt: daysFromNow(3) }), NOW)).toBe(false);
  });
});

describe("spend totals and series", () => {
  const items = [
    item({ amount: 100 }),
    item({ amount: 1200, billingCycle: "ANNUAL" }),
    item({ amount: 50, createdAt: new Date(2026, 10, 2) }), // added in November
  ];

  it("sums the monthly run-rate", () => {
    expect(monthlyTotal(items, NOW)).toBe(250);
  });

  it("builds a six-month series ending in the current month", () => {
    const series = spendSeries(items, 6, NOW);
    expect(series).toHaveLength(6);
    expect(series.at(-1)).toMatchObject({ month: "2026-11", total: 250 });
    expect(series.at(-2)).toMatchObject({ month: "2026-10", total: 200 });
  });

  it("computes month-over-month growth", () => {
    expect(monthOverMonth(spendSeries(items, 6, NOW))).toBeCloseTo(0.25);
  });
});

describe("categoryBreakdown", () => {
  it("groups by category, biggest first", () => {
    const rows = [
      { ...item({ amount: 10, categoryId: "a" }), categoryName: "A", categoryColor: "#111" },
      { ...item({ amount: 30, categoryId: "b" }), categoryName: "B", categoryColor: "#222" },
      { ...item({ amount: 5, categoryId: null }), categoryName: null, categoryColor: null },
    ];
    const slices = categoryBreakdown(rows, NOW);
    expect(slices.map((s) => s.name)).toEqual(["B", "A", "Uncategorized"]);
  });
});

describe("upcomingRenewals", () => {
  it("returns active renewals inside the window, soonest first", () => {
    const later = item({ nextRenewalDate: daysFromNow(6) });
    const sooner = item({ nextRenewalDate: daysFromNow(2) });
    const outside = item({ nextRenewalDate: daysFromNow(20) });
    const cancelled = item({ nextRenewalDate: daysFromNow(1), status: "CANCELLED" });
    expect(upcomingRenewals([later, outside, sooner, cancelled], 7, NOW)).toEqual([sooner, later]);
  });

  it("counts calendar days, whatever the time of day", () => {
    // Renews on day 7 at 23:00; it's 12:00 now. Still "in 7 days".
    const lateOnDay7 = item({ nextRenewalDate: new Date(2026, 10, 22, 23, 0) });
    expect(upcomingRenewals([lateOnDay7], 7, NOW)).toEqual([lateOnDay7]);
  });
});

describe("cancelledSavings", () => {
  const cancelled = (daysAgo: number, over: Parameters<typeof item>[0] = {}) => item({ status: "CANCELLED", cancelledAt: daysFromNow(-daysAgo), ...over });

  it("adds up a year of what was cancelled in the last twelve months", () => {
    const savings = cancelledSavings([cancelled(30, { amount: 50 }), cancelled(200, { amount: 1200, billingCycle: "ANNUAL" }), item({ amount: 999 })], "EUR", 365, NOW);
    // 50 a month is 600 a year; the yearly one counts its 1200 once.
    expect(savings).toEqual({ yearly: 1800, count: 2 });
  });

  it("leaves out what was cancelled longer ago, or only scheduled to end", () => {
    const old = cancelled(400, { amount: 50 });
    const future = item({ status: "CANCELLED", cancelledAt: daysFromNow(10), amount: 50 });
    const noDate = item({ status: "CANCELLED", cancelledAt: null, amount: 50 });
    expect(cancelledSavings([old, future, noDate], "EUR", 365, NOW)).toEqual({ yearly: 0, count: 0 });
  });

  it("never counts one-off purchases, paused tools or another currency", () => {
    const oneOff = cancelled(10, { amount: 500, billingCycle: "ONE_TIME" });
    const paused = item({ status: "PAUSED", cancelledAt: daysFromNow(-10), amount: 50 });
    const dollars = { ...cancelled(10, { amount: 50 }), currency: "USD" };
    expect(cancelledSavings([oneOff, paused, dollars], "EUR", 365, NOW)).toEqual({ yearly: 0, count: 0 });
    expect(cancelledSavings([dollars], "usd", 365, NOW)).toEqual({ yearly: 600, count: 1 });
  });
});
