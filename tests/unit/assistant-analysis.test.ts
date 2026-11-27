import { describe, expect, it } from "vitest";
import { breakdown, comparePeriods, parseDay, totalsByCurrency, unusualExpenses, type Row } from "@/server/assistant/analysis";

const NOW = new Date("2026-11-27T12:00:00Z");
let n = 0;
const row = (over: Partial<Row> = {}): Row => ({
  id: `e${++n}`,
  description: "Spesa",
  amount: 100,
  currency: "EUR",
  expenseDate: new Date("2026-11-10T00:00:00Z"),
  status: "PAID",
  category: "OTHER",
  supplierId: null,
  supplierName: null,
  departmentName: null,
  ...over,
});

describe("totals and breakdowns", () => {
  it("never adds different currencies", () => {
    expect(totalsByCurrency([row({ amount: 10 }), row({ amount: 5.5 }), row({ amount: 7, currency: "USD" })])).toEqual([
      { currency: "EUR", total: 15.5 },
      { currency: "USD", total: 7 },
    ]);
  });

  it("groups by category, department or supplier, biggest first", () => {
    const rows = [
      row({ category: "RENT", amount: 1200 }),
      row({ category: "TRAVEL", amount: 80, departmentName: "Vendite" }),
      row({ category: "TRAVEL", amount: 40, departmentName: "Vendite" }),
    ];
    expect(breakdown(rows, "category").map((g) => [g.group, g.count, g.totals[0].total])).toEqual([
      ["RENT", 1, 1200],
      ["TRAVEL", 2, 120],
    ]);
    expect(breakdown(rows, "department").map((g) => g.group)).toEqual(["(none)", "Vendite"]);
  });
});

describe("comparePeriods", () => {
  it("gives the change in total and the groups that moved most", () => {
    const oct = [row({ category: "RENT", amount: 1200 }), row({ category: "TRAVEL", amount: 100 })];
    const nov = [row({ category: "RENT", amount: 1200 }), row({ category: "TRAVEL", amount: 400 }), row({ category: "MEALS", amount: 50 })];
    const c = comparePeriods(oct, nov, "category");
    expect(c.totals).toEqual([{ currency: "EUR", first: 1300, second: 1650, change: 350, changePct: 26.92 }]);
    expect(c.groups.map((g) => [g.group, g.change])).toEqual([
      ["TRAVEL", 300],
      ["MEALS", 50],
      ["RENT", 0],
    ]);
  });

  it("has no percentage when the first period is empty", () => {
    expect(comparePeriods([], [row()], null).totals[0].changePct).toBeNull();
  });
});

describe("unusualExpenses", () => {
  it("flags an expense far above its category's usual amount", () => {
    const rows = [
      row({ category: "SUPPLIES", amount: 40, expenseDate: new Date("2026-05-01T00:00:00Z") }),
      row({ category: "SUPPLIES", amount: 55, expenseDate: new Date("2026-07-01T00:00:00Z") }),
      row({ category: "SUPPLIES", amount: 60, expenseDate: new Date("2026-09-01T00:00:00Z") }),
      row({ category: "SUPPLIES", amount: 900, description: "Toner x50", expenseDate: new Date("2026-11-20T00:00:00Z") }),
    ];
    const u = unusualExpenses(rows, NOW, 90);
    expect(u.large).toHaveLength(1);
    expect(u.large[0]).toMatchObject({ description: "Toner x50", amount: 900, usualForCategory: 57.5 });
  });

  it("needs three expenses in the category to call one unusual", () => {
    const rows = [row({ category: "TAXES", amount: 50 }), row({ category: "TAXES", amount: 5000 })];
    expect(unusualExpenses(rows, NOW, 90).large).toEqual([]);
  });

  it("finds the same amount to the same supplier within a week", () => {
    const rows = [
      row({ supplierId: "s1", supplierName: "Enel", amount: 318.4, expenseDate: new Date("2026-11-10T00:00:00Z") }),
      row({ supplierId: "s1", supplierName: "Enel", amount: 318.4, expenseDate: new Date("2026-11-14T00:00:00Z") }),
      row({ supplierId: "s1", supplierName: "Enel", amount: 318.4, expenseDate: new Date("2026-10-01T00:00:00Z") }), // outside the window
      row({ supplierId: "s2", supplierName: "Fastweb", amount: 318.4, expenseDate: new Date("2026-11-11T00:00:00Z") }),
    ];
    const u = unusualExpenses(rows, NOW, 30);
    expect(u.repeated).toHaveLength(1);
    expect(u.repeated[0].first.date).toBe("2026-11-10");
    expect(u.repeated[0].second.date).toBe("2026-11-14");
  });

  it("ignores cancelled expenses", () => {
    const rows = [
      row({ supplierId: "s1", amount: 10, expenseDate: new Date("2026-11-10T00:00:00Z") }),
      row({ supplierId: "s1", amount: 10, status: "CANCELLED", expenseDate: new Date("2026-11-11T00:00:00Z") }),
    ];
    expect(unusualExpenses(rows, NOW, 30).repeated).toEqual([]);
  });
});

describe("parseDay", () => {
  it("keeps a day past the month's end inside the month", () => {
    expect(parseDay("2026-11-31").toISOString().slice(0, 10)).toBe("2026-11-30");
    expect(parseDay("2026-02-30").toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(parseDay("2028-02-30").toISOString().slice(0, 10)).toBe("2028-02-29");
    expect(parseDay("2026-11-05").toISOString()).toBe("2026-11-05T00:00:00.000Z");
  });
});
