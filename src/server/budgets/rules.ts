// Budgets: which period we're in, what counts toward it, how far along it is.
// Pure, so the arithmetic is unit-tested; the router and the alerts use it.
//
// What a budget counts so far in its period:
// - expenses dated from the period's first day up to today, paid or not
//   (an unpaid invoice is money already committed); cancelled ones never;
// - subscriptions at their monthly run-rate, for each month of the period
//   that has started (a subscription is committed for the whole month).
// "Committed by the end" adds the expenses dated later in the period and
// the months of subscriptions still to come.
import type { ExpenseCategory, ExpenseStatus } from "@/server/expenses/rules";

export const BUDGET_SCOPES = ["ALL", "EXPENSES", "SUBSCRIPTIONS", "CATEGORY", "DEPARTMENT"] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];
export const BUDGET_PERIODS = ["MONTHLY", "QUARTERLY", "YEARLY"] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];

export interface BudgetLike {
  scope: BudgetScope;
  category: ExpenseCategory | null;
  departmentId: string | null;
  period: BudgetPeriod;
  amount: number;
  currency: string;
  warnAt: number;
}

export interface BudgetExpense {
  amount: number;
  currency: string;
  expenseDate: Date;
  status: ExpenseStatus;
  category: ExpenseCategory;
  departmentId: string | null;
}

export interface PeriodInfo {
  /** First day (UTC midnight) and the first day after the period. */
  start: Date;
  end: Date;
  /** "2026-11", "2026-Q4", "2026": names the period in alert keys. */
  key: string;
  year: number;
  /** 1-12 for MONTHLY, 1-4 for QUARTERLY, 0 for YEARLY. */
  index: number;
  monthsTotal: number;
  /** Months of the period that have started, today's included. */
  monthsStarted: number;
  /** Calendar days left, today included. */
  daysLeft: number;
}

const MONTHS: Record<BudgetPeriod, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

/** The period `now` falls in (local calendar), with its bounds as UTC calendar days. */
export function periodOf(period: BudgetPeriod, now: Date = new Date()): PeriodInfo {
  const y = now.getFullYear();
  const m = now.getMonth();
  const firstMonth = period === "MONTHLY" ? m : period === "QUARTERLY" ? m - (m % 3) : 0;
  const months = MONTHS[period];
  const start = new Date(Date.UTC(y, firstMonth, 1));
  const end = new Date(Date.UTC(y, firstMonth + months, 1));
  const today = Date.UTC(y, m, now.getDate());
  const index = period === "MONTHLY" ? m + 1 : period === "QUARTERLY" ? firstMonth / 3 + 1 : 0;
  const key =
    period === "MONTHLY" ? `${y}-${String(m + 1).padStart(2, "0")}` : period === "QUARTERLY" ? `${y}-Q${index}` : `${y}`;
  return {
    start,
    end,
    key,
    year: y,
    index,
    monthsTotal: months,
    monthsStarted: m - firstMonth + 1,
    daysLeft: Math.round((end.getTime() - today) / 86_400_000),
  };
}

/** Whether an expense belongs to this budget (ignoring date and currency). */
export function countsExpense(b: Pick<BudgetLike, "scope" | "category" | "departmentId">, e: BudgetExpense): boolean {
  if (e.status === "CANCELLED") return false;
  switch (b.scope) {
    case "ALL":
    case "EXPENSES":
      return true;
    case "CATEGORY":
      return e.category === b.category;
    case "DEPARTMENT":
      return !!b.departmentId && e.departmentId === b.departmentId;
    default:
      return false;
  }
}

export const countsSubscriptions = (scope: BudgetScope) => scope === "ALL" || scope === "SUBSCRIPTIONS";

export type BudgetLevel = "ok" | "warning" | "over";

export interface BudgetProgress {
  period: PeriodInfo;
  spent: number;
  fromExpenses: number;
  fromSubscriptions: number;
  /** Spent plus what is already planned for the rest of the period. */
  committed: number;
  remaining: number;
  /** spent / amount, 0.83 = 83%. */
  ratio: number;
  level: BudgetLevel;
  /** Not over yet, but what's already committed will take it over. */
  willExceed: boolean;
  /** Expenses in other currencies, left out (never mixed). */
  otherCurrencies: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const dayKey = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/**
 * Where a budget stands. `subscriptionsMonthly` is the run-rate of active
 * subscriptions in the budget's currency (0 when the scope doesn't count them).
 */
export function budgetProgress(
  b: BudgetLike,
  expenses: BudgetExpense[],
  subscriptionsMonthly: number,
  now: Date = new Date(),
): BudgetProgress {
  const period = periodOf(b.period, now);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let toDate = 0;
  let later = 0;
  let otherCurrencies = 0;
  for (const e of expenses) {
    const d = dayKey(e.expenseDate);
    if (d < period.start.getTime() || d >= period.end.getTime() || !countsExpense(b, e)) continue;
    if (e.currency !== b.currency) {
      otherCurrencies += 1;
      continue;
    }
    if (d <= today) toDate += e.amount;
    else later += e.amount;
  }
  const subs = countsSubscriptions(b.scope) ? subscriptionsMonthly : 0;
  const fromSubscriptions = round2(subs * period.monthsStarted);
  const fromExpenses = round2(toDate);
  const spent = round2(fromExpenses + fromSubscriptions);
  const committed = round2(spent + later + subs * (period.monthsTotal - period.monthsStarted));
  const ratio = b.amount > 0 ? spent / b.amount : 0;
  const level: BudgetLevel = spent > b.amount ? "over" : ratio * 100 >= b.warnAt ? "warning" : "ok";
  return {
    period,
    spent,
    fromExpenses,
    fromSubscriptions,
    committed,
    remaining: round2(b.amount - spent),
    ratio,
    level,
    willExceed: level !== "over" && committed > b.amount,
    otherCurrencies,
  };
}

/** Whether one more budget fits the plan. */
export const canAddBudget = (count: number, limit: number) => count < limit;
