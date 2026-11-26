import { describe, expect, it } from "vitest";
import { PLAN_LIMITS } from "@/lib/plans";
import { canAddExpense, isOverdue, paidFields, shownStatus, summarize, type ExpenseLike } from "@/server/expenses/rules";

const NOW = new Date(2026, 10, 15, 12, 0, 0); // 15 Nov 2026, local time
const day = (s: string) => new Date(`${s}T00:00:00Z`);

const e = (over: Partial<ExpenseLike> = {}): ExpenseLike => ({
  amount: 100,
  currency: "EUR",
  expenseDate: day("2026-11-10"),
  dueDate: null,
  status: "PAID",
  category: "OTHER",
  ...over,
});

describe("overdue", () => {
  it("is an open expense whose due date is before today", () => {
    expect(isOverdue(e({ status: "INVOICED", dueDate: day("2026-11-14") }), NOW)).toBe(true);
    expect(isOverdue(e({ status: "PARTIALLY_PAID", dueDate: day("2026-11-01") }), NOW)).toBe(true);
  });

  it("is not due today, paid, cancelled or without a due date", () => {
    expect(isOverdue(e({ status: "INVOICED", dueDate: day("2026-11-15") }), NOW)).toBe(false);
    expect(isOverdue(e({ status: "PAID", dueDate: day("2026-11-01") }), NOW)).toBe(false);
    expect(isOverdue(e({ status: "CANCELLED", dueDate: day("2026-11-01") }), NOW)).toBe(false);
    expect(isOverdue(e({ status: "PLANNED", dueDate: null }), NOW)).toBe(false);
  });

  it("shows OVERDUE instead of the stored status", () => {
    expect(shownStatus(e({ status: "PLANNED", dueDate: day("2026-11-02") }), NOW)).toBe("OVERDUE");
    expect(shownStatus(e({ status: "PLANNED" }), NOW)).toBe("PLANNED");
  });
});

describe("summarize", () => {
  it("adds this month, last month, what is still to pay and what is overdue", () => {
    const s = summarize(
      [
        e({ amount: 1200, category: "RENT", expenseDate: day("2026-11-01") }),
        e({ amount: 80.5, category: "UTILITIES", status: "INVOICED", dueDate: day("2026-11-12"), expenseDate: day("2026-11-03") }),
        e({ amount: 300, category: "TRAVEL", status: "PLANNED", dueDate: day("2026-12-01"), expenseDate: day("2026-11-20") }),
        e({ amount: 900, expenseDate: day("2026-10-28") }),
        e({ amount: 999, status: "CANCELLED", expenseDate: day("2026-11-05") }),
      ],
      NOW,
    );
    expect(s.thisMonth).toBe(1580.5);
    expect(s.lastMonth).toBe(900);
    expect(s.toPay).toBe(380.5);
    expect(s.overdue).toEqual({ count: 1, total: 80.5 });
    expect(s.byCategory.map((c) => c.category)).toEqual(["RENT", "TRAVEL", "UTILITIES"]);
  });

  it("never adds currencies together: totals use the main one and count the rest", () => {
    const s = summarize([e({ amount: 100 }), e({ amount: 50 }), e({ amount: 70, currency: "USD" })], NOW);
    expect(s.currency).toBe("EUR");
    expect(s.thisMonth).toBe(150);
    expect(s.otherCurrencies).toBe(1);
  });

  it("puts January's previous month in December of the year before", () => {
    const jan = new Date(2027, 0, 10, 12);
    const s = summarize([e({ amount: 40, expenseDate: day("2026-12-31") }), e({ amount: 10, expenseDate: day("2027-01-02") })], jan);
    expect(s.thisMonth).toBe(10);
    expect(s.lastMonth).toBe(40);
  });

  it("is empty and in the fallback currency with nothing recorded", () => {
    const s = summarize([], NOW);
    expect(s).toMatchObject({ currency: "EUR", thisMonth: 0, toPay: 0, byCategory: [], otherCurrencies: 0 });
  });
});

describe("plan allowance", () => {
  it("allows 100 a month on Solo, 500 on Starter, no limit on Pro", () => {
    expect(canAddExpense(99, PLAN_LIMITS.SOLO.expensesPerMonth)).toBe(true);
    expect(canAddExpense(100, PLAN_LIMITS.SOLO.expensesPerMonth)).toBe(false);
    expect(canAddExpense(500, PLAN_LIMITS.STARTER.expensesPerMonth)).toBe(false);
    expect(canAddExpense(100_000, PLAN_LIMITS.PRO.expensesPerMonth)).toBe(true);
    expect(canAddExpense(0, PLAN_LIMITS.FREE.expensesPerMonth)).toBe(false);
  });
});

it("marking paid sets the status and today's date", () => {
  const f = paidFields(NOW);
  expect(f.status).toBe("PAID");
  expect(f.paidAt.toISOString().slice(0, 10)).toBe("2026-11-15");
});
