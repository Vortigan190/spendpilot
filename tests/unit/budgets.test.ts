import { describe, expect, it } from "vitest";
import { PLAN_LIMITS } from "@/lib/plans";
import { budgetProgress, canAddBudget, countsExpense, periodOf, type BudgetExpense, type BudgetLike } from "@/server/budgets/rules";

const NOW = new Date(2026, 10, 15, 12, 0, 0); // 15 Nov 2026, local time
const day = (s: string) => new Date(`${s}T00:00:00Z`);

const budget = (over: Partial<BudgetLike> = {}): BudgetLike => ({
  scope: "EXPENSES",
  category: null,
  departmentId: null,
  period: "MONTHLY",
  amount: 1000,
  currency: "EUR",
  warnAt: 80,
  ...over,
});
const e = (over: Partial<BudgetExpense> = {}): BudgetExpense => ({
  amount: 100,
  currency: "EUR",
  expenseDate: day("2026-11-10"),
  status: "PAID",
  category: "OTHER",
  departmentId: null,
  ...over,
});

describe("periodOf", () => {
  it("finds the month, quarter and year, with how much of it has started", () => {
    expect(periodOf("MONTHLY", NOW)).toMatchObject({ key: "2026-11", monthsTotal: 1, monthsStarted: 1, daysLeft: 16 });
    const q = periodOf("QUARTERLY", NOW);
    expect(q).toMatchObject({ key: "2026-Q4", index: 4, monthsTotal: 3, monthsStarted: 2 });
    expect(q.start.toISOString().slice(0, 10)).toBe("2026-10-01");
    expect(q.end.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(periodOf("YEARLY", NOW)).toMatchObject({ key: "2026", monthsTotal: 12, monthsStarted: 11 });
  });

  it("handles the first quarter and January", () => {
    expect(periodOf("QUARTERLY", new Date(2027, 0, 3))).toMatchObject({ key: "2027-Q1", monthsStarted: 1 });
    expect(periodOf("MONTHLY", new Date(2027, 0, 31))).toMatchObject({ key: "2027-01", daysLeft: 1 });
  });
});

describe("what a budget counts", () => {
  it("matches expenses by scope, never cancelled ones", () => {
    expect(countsExpense(budget({ scope: "CATEGORY", category: "TRAVEL" }), e({ category: "TRAVEL" }))).toBe(true);
    expect(countsExpense(budget({ scope: "CATEGORY", category: "TRAVEL" }), e({ category: "MEALS" }))).toBe(false);
    expect(countsExpense(budget({ scope: "DEPARTMENT", departmentId: "d1" }), e({ departmentId: "d1" }))).toBe(true);
    expect(countsExpense(budget({ scope: "DEPARTMENT", departmentId: "d1" }), e({ departmentId: null }))).toBe(false);
    expect(countsExpense(budget({ scope: "SUBSCRIPTIONS" }), e())).toBe(false);
    expect(countsExpense(budget(), e({ status: "CANCELLED" }))).toBe(false);
  });
});

describe("budgetProgress", () => {
  it("adds this month's expenses up to today, and warns at the threshold", () => {
    const p = budgetProgress(
      budget(),
      [
        e({ amount: 500, expenseDate: day("2026-11-01") }),
        e({ amount: 300, status: "INVOICED", expenseDate: day("2026-11-15") }), // today counts
        e({ amount: 900, expenseDate: day("2026-10-31") }), // last month
        e({ amount: 250, status: "PLANNED", expenseDate: day("2026-11-28") }), // later this month
      ],
      0,
      NOW,
    );
    expect(p.spent).toBe(800);
    expect(p.level).toBe("warning");
    expect(p.committed).toBe(1050);
    expect(p.willExceed).toBe(true);
    expect(p.remaining).toBe(200);
  });

  it("is over once spending passes the amount, not when it equals it", () => {
    expect(budgetProgress(budget(), [e({ amount: 1000 })], 0, NOW).level).toBe("warning");
    expect(budgetProgress(budget(), [e({ amount: 1000.01 })], 0, NOW).level).toBe("over");
    expect(budgetProgress(budget({ warnAt: 95 }), [e({ amount: 900 })], 0, NOW).level).toBe("ok");
  });

  it("counts subscriptions per month started, only for scopes that include them", () => {
    const q = budgetProgress(budget({ scope: "ALL", period: "QUARTERLY", amount: 10_000 }), [e({ amount: 1000 })], 2000, NOW);
    expect(q.fromSubscriptions).toBe(4000); // October and November
    expect(q.spent).toBe(5000);
    expect(q.committed).toBe(7000); // December still to come
    const only = budgetProgress(budget({ scope: "SUBSCRIPTIONS" }), [e({ amount: 1000 })], 2000, NOW);
    expect(only).toMatchObject({ fromExpenses: 0, fromSubscriptions: 2000 });
    expect(budgetProgress(budget(), [], 2000, NOW).fromSubscriptions).toBe(0);
  });

  it("leaves other currencies out and counts them", () => {
    const p = budgetProgress(budget(), [e({ amount: 100 }), e({ amount: 70, currency: "USD" })], 0, NOW);
    expect(p.spent).toBe(100);
    expect(p.otherCurrencies).toBe(1);
  });

  it("allows 3 budgets on Solo, 15 on Starter, no limit on Pro", () => {
    expect(canAddBudget(2, PLAN_LIMITS.SOLO.budgets)).toBe(true);
    expect(canAddBudget(3, PLAN_LIMITS.SOLO.budgets)).toBe(false);
    expect(canAddBudget(15, PLAN_LIMITS.STARTER.budgets)).toBe(false);
    expect(canAddBudget(500, PLAN_LIMITS.PRO.budgets)).toBe(true);
  });
});
