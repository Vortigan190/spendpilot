import { describe, expect, it } from "vitest";
import { buildOutlook, type RenewalSub } from "@/server/renewals/rules";

const NOW = new Date(Date.UTC(2026, 10, 15, 12));
let seq = 0;
const sub = (over: Partial<RenewalSub> = {}): RenewalSub => {
  seq += 1;
  return {
    id: `s${seq}`,
    name: `Tool ${seq}`,
    amount: 1200,
    currency: "EUR",
    billingCycle: "ANNUAL",
    status: "ACTIVE",
    createdAt: new Date(Date.UTC(2025, 0, 1)),
    cancelledAt: null,
    archivedAt: null,
    nextRenewalDate: new Date(Date.UTC(2026, 11, 3)),
    logoUrl: null,
    ownerName: "Ana",
    ownerId: "m1",
    categoryName: "Design",
    categoryColor: "#c2477f",
    categoryId: "c1",
    reviewedAt: null,
    ...over,
  };
};

describe("the renewals outlook", () => {
  it("lays out twelve months starting with this one", () => {
    const o = buildOutlook([], "EUR", NOW);
    expect(o.months.map((m) => m.key)).toEqual([
      "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04",
      "2027-05", "2027-06", "2027-07", "2027-08", "2027-09", "2027-10",
    ]);
    expect(o.count).toBe(0);
  });

  it("puts a yearly plan in its month once, and a quarterly one four times", () => {
    const o = buildOutlook([sub({ name: "Figma" }), sub({ name: "Ads", billingCycle: "QUARTERLY", amount: 300, nextRenewalDate: new Date(Date.UTC(2026, 10, 20)) })], "EUR", NOW);
    expect(o.months[1].renewals.map((r) => r.name)).toEqual(["Figma"]);
    expect(o.months.flatMap((m) => m.renewals).filter((r) => r.name === "Ads")).toHaveLength(4);
    expect(o.total).toBe(1200 + 4 * 300);
  });

  it("sums monthly plans apart instead of listing them every month", () => {
    const o = buildOutlook([sub({ billingCycle: "MONTHLY", amount: 50 }), sub({ billingCycle: "MONTHLY", amount: 25 })], "EUR", NOW);
    expect(o.count).toBe(0);
    expect(o.monthly).toEqual({ count: 2, total: 75 });
  });

  it("counts what renews within 30 days, and what's left to decide within 90", () => {
    const soon = sub({ nextRenewalDate: new Date(Date.UTC(2026, 10, 30)) });
    const soonReviewed = sub({ nextRenewalDate: new Date(Date.UTC(2026, 11, 1)), reviewedAt: new Date(Date.UTC(2026, 10, 10)) });
    const later = sub({ nextRenewalDate: new Date(Date.UTC(2027, 2, 1)) });
    const o = buildOutlook([soon, soonReviewed, later], "EUR", NOW);
    expect(o.next30.count).toBe(2);
    expect(o.toReview).toBe(1);
  });

  it("leaves out other currencies, cancelled plans and plans without a date", () => {
    const o = buildOutlook(
      [sub({ currency: "USD" }), sub({ status: "CANCELLED", cancelledAt: new Date(Date.UTC(2026, 9, 1)) }), sub({ nextRenewalDate: null })],
      "EUR",
      NOW,
    );
    expect(o.count).toBe(0);
  });

  it("groups the year's renewals by category, biggest first", () => {
    const o = buildOutlook([sub({ amount: 100, categoryId: "a", categoryName: "A" }), sub({ amount: 900, categoryId: "b", categoryName: "B" })], "EUR", NOW);
    expect(o.byCategory.map((c) => c.name)).toEqual(["B", "A"]);
  });
});
