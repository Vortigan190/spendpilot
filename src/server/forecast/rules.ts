// What the coming months will cost. Two parts, always shown apart:
// - scheduled: subscriptions on their renewal dates, contracts on their
//   billing dates, expenses already entered with a future date;
// - estimated: everyday spending nobody has entered yet, from what a usual
//   month has cost (the median of the last months).
// Pure, so every rule is unit-tested. Dates are calendar days (UTC midnight);
// amounts in one currency, never converted.
import { budgetProgress, countsExpense, periodOf, type BudgetExpense, type BudgetLevel, type BudgetLike } from "@/server/budgets/rules";
import { addMonths, today, type ContractLike } from "@/server/contracts/rules";
import { isCountedAt, toMonthly } from "@/server/services/spend";
import type { BillingCycle, SpendItem } from "@/types";

export const HORIZONS = [3, 6, 12] as const;
export type Horizon = (typeof HORIZONS)[number];
/** Complete months of history shown, and used for the usual month. */
export const HISTORY_MONTHS = 6;
/** How far ahead the list of big payments looks. */
export const UPCOMING_DAYS = 90;
export const UPCOMING_MAX = 8;

export type ForecastSub = Pick<SpendItem, "id" | "name" | "amount" | "billingCycle" | "status" | "createdAt" | "cancelledAt" | "archivedAt" | "nextRenewalDate"> & {
  currency: string;
};

export interface ForecastContract extends ContractLike {
  id: string;
  title: string;
  currency: string;
  supplierId: string | null;
}

export interface ForecastExpense extends BudgetExpense {
  id: string;
  description: string;
  supplierId: string | null;
}

export type ChargeKind = "subscription" | "contract" | "expense";

export interface Charge {
  date: Date;
  amount: number;
  kind: ChargeKind;
  id: string;
  name: string;
}

export interface MonthForecast {
  /** "2026-11" */
  month: string;
  kind: "past" | "current" | "future";
  subscriptions: number;
  contracts: number;
  expenses: number;
  /** Everyday spending not entered yet; 0 for past months. */
  estimate: number;
  total: number;
  /** Current month only: what is dated up to today. */
  spentSoFar: number | null;
}

export interface Typical {
  /** What a usual month costs in everyday expenses. */
  amount: number;
  /** How many months it was worked out from. */
  months: number;
}

export interface Forecast {
  currency: string;
  months: MonthForecast[];
  typical: Typical | null;
  /** The biggest payments due soon, by date. */
  upcoming: Charge[];
  /** The months ahead (the current one excluded), added up. */
  ahead: { scheduled: number; estimate: number; total: number };
  /** Rows in other currencies, left out. */
  otherCurrencies: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 86_400_000;

/** The calendar day of a stored date or date-time. */
export const dayOf = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const monthOf = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const firstOfMonth = (key: string) => new Date(`${key}-01T00:00:00Z`);
const monthsBetween = (a: Date, b: Date) => (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();

/** Month keys from `back` months before `now`'s month to `ahead` months after it. */
export function monthRange(now: Date, back: number, ahead: number): string[] {
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  return Array.from({ length: back + ahead + 1 }, (_, i) => monthOf(addMonths(start, i - back)));
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const CYCLE_MONTHS: Partial<Record<BillingCycle, number>> = { MONTHLY: 1, QUARTERLY: 3, SEMI_ANNUAL: 6, ANNUAL: 12 };

/**
 * When a subscription charges, from `from` (included) to `to` (excluded).
 * Fixed cycles step from the renewal date, backwards too (the past months);
 * usage-based and custom ones, or a cycle with no date, cost their monthly
 * equivalent on the 1st. Each charge only while it counts (not cancelled,
 * paused or archived by then).
 */
export function subscriptionCharges(s: ForecastSub, from: Date, to: Date): Charge[] {
  const out: Charge[] = [];
  const push = (date: Date, amount: number) => {
    if (date >= from && date < to && amount > 0 && isCountedAt(s, date)) out.push({ date, amount: round2(amount), kind: "subscription", id: s.id, name: s.name });
  };
  const step = CYCLE_MONTHS[s.billingCycle];
  if (s.billingCycle === "ONE_TIME") {
    if (s.nextRenewalDate) push(dayOf(s.nextRenewalDate), s.amount);
  } else if (step && s.nextRenewalDate) {
    const anchor = dayOf(s.nextRenewalDate);
    // Always from the anchor (anchor + k cycles), so the 31st doesn't drift to the 28th.
    for (let k = Math.floor(monthsBetween(anchor, from) / step) - 1; k <= Math.ceil(monthsBetween(anchor, to) / step) + 1; k++) {
      push(addMonths(anchor, step * k), s.amount);
    }
  } else {
    const monthly = toMonthly(s.amount, s.billingCycle);
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)); d < to; d = addMonths(d, 1)) push(d, monthly);
  }
  return out;
}

const BILLING_MONTHS = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 } as const;

/** The last day a contract runs; null while it keeps renewing. */
export function contractStops(c: ContractLike): Date | null {
  if (!c.endDate) return c.cancelledAt ? new Date(dayOf(c.cancelledAt).getTime() + c.noticeDays * DAY) : null;
  if (!c.autoRenew) return c.endDate;
  if (!c.cancelledAt) return null;
  // Notice given: it runs to the end of the term the notice fell in.
  let end = c.endDate;
  while (c.cancelledAt > end) end = addMonths(end, Math.max(1, c.renewalMonths));
  return end;
}

/** A contract's payments from `from` (included) to `to` (excluded): one per billing period from its start. */
export function contractCharges(c: ForecastContract, from: Date, to: Date): Charge[] {
  if (c.amount === null || c.amount <= 0) return [];
  const charge = (date: Date): Charge => ({ date, amount: c.amount!, kind: "contract", id: c.id, name: c.title });
  if (c.billing === "ONE_OFF") return c.startDate >= from && c.startDate < to ? [charge(c.startDate)] : [];
  const stops = contractStops(c);
  const out: Charge[] = [];
  const step = BILLING_MONTHS[c.billing];
  for (let i = 0, d = c.startDate; d < to && (!stops || d < stops); d = addMonths(c.startDate, step * ++i)) {
    if (d >= from) out.push(charge(d));
  }
  return out;
}

/**
 * Everyday spending: expenses that aren't cancelled and don't come from a
 * contract's supplier (those are counted from the contract itself).
 */
const isEveryday = (e: ForecastExpense, contractSuppliers: Set<string>) =>
  e.status !== "CANCELLED" && !(e.supplierId && contractSuppliers.has(e.supplierId));

/**
 * What a usual month costs: the median of the complete months before this one
 * (the average when there are fewer than three), counting only months since
 * the first expense. null with no complete month to go on.
 */
export function typicalMonth(expenses: { amount: number; expenseDate: Date }[], now: Date, since: Date | null): Typical | null {
  if (!since) return null;
  const first = monthOf(dayOf(since));
  const months = monthRange(now, HISTORY_MONTHS, 0).slice(0, -1).filter((m) => m >= first);
  if (!months.length) return null;
  const totals = new Map(months.map((m) => [m, 0]));
  for (const e of expenses) {
    const m = monthOf(e.expenseDate);
    if (totals.has(m)) totals.set(m, totals.get(m)! + e.amount);
  }
  const values = [...totals.values()];
  const amount = values.length >= 3 ? median(values) : values.reduce((a, b) => a + b, 0) / values.length;
  return { amount: round2(amount), months: values.length };
}

export interface ForecastInput {
  now: Date;
  horizon: number;
  currency: string;
  subscriptions: ForecastSub[];
  contracts: ForecastContract[];
  /** From the start of the history to the end of the horizon. */
  expenses: ForecastExpense[];
  /** The date of the workspace's first expense, for the usual month. */
  since: Date | null;
}

export function buildForecast(input: ForecastInput): Forecast {
  const { now, horizon, currency } = input;
  const t = today(now);
  const keys = monthRange(now, HISTORY_MONTHS, horizon);
  const current = monthOf(t);
  const from = firstOfMonth(keys[0]);
  const to = addMonths(firstOfMonth(keys[keys.length - 1]), 1);

  // Rows in another currency are left out; only those that would have counted are reported.
  const other = <T extends { currency: string }>(rows: T[], counts: (r: T) => boolean) => rows.filter((r) => r.currency !== currency && counts(r)).length;
  const otherCurrencies =
    other(input.subscriptions, (s) => subscriptionCharges(s, from, to).length > 0) +
    other(input.contracts, (c) => contractCharges(c, t, to).length > 0) +
    other(input.expenses, (e) => e.status !== "CANCELLED");
  const subs = input.subscriptions.filter((s) => s.currency === currency);
  const contracts = input.contracts.filter((c) => c.currency === currency && c.amount !== null);
  const expenses = input.expenses.filter((e) => e.currency === currency && e.status !== "CANCELLED");
  const contractSuppliers = new Set(contracts.map((c) => c.supplierId).filter((s): s is string => !!s));
  const everyday = expenses.filter((e) => isEveryday(e, contractSuppliers));

  const subCharges = subs.flatMap((s) => subscriptionCharges(s, from, to));
  // Contracts count from today on (before that, what was paid is in the
  // expenses), and not in a month that already has an expense from that supplier.
  const supplierMonths = new Set(expenses.filter((e) => e.supplierId).map((e) => `${e.supplierId}|${monthOf(e.expenseDate)}`));
  const contractChargesAhead = contracts.flatMap((c) =>
    contractCharges(c, t, to).filter((ch) => !(c.supplierId && supplierMonths.has(`${c.supplierId}|${monthOf(ch.date)}`))),
  );

  const typical = typicalMonth(everyday, now, input.since);
  const sum = (rows: { amount: number }[]) => round2(rows.reduce((a, r) => a + r.amount, 0));
  const inMonth = <T extends { date?: Date; expenseDate?: Date }>(rows: T[], m: string) =>
    rows.filter((r) => monthOf((r.date ?? r.expenseDate)!) === m);

  const months = keys.map((m): MonthForecast => {
    const kind = m < current ? "past" : m === current ? "current" : "future";
    const s = inMonth(subCharges, m);
    const e = inMonth(expenses, m);
    const c = kind === "past" ? [] : inMonth(contractChargesAhead, m);
    const estimate = kind === "past" || !typical ? 0 : round2(Math.max(0, typical.amount - sum(inMonth(everyday, m))));
    const row = { subscriptions: sum(s), contracts: sum(c), expenses: sum(e), estimate };
    return {
      month: m,
      kind,
      ...row,
      total: round2(row.subscriptions + row.contracts + row.expenses + row.estimate),
      spentSoFar: kind === "current" ? round2(sum(s.filter((x) => x.date <= t)) + sum(e.filter((x) => x.expenseDate <= t))) : null,
    };
  });

  const soon = new Date(t.getTime() + UPCOMING_DAYS * DAY);
  const due: Charge[] = [
    ...subCharges,
    ...contractChargesAhead,
    ...expenses.filter((e) => e.status !== "PAID").map((e): Charge => ({ date: e.expenseDate, amount: e.amount, kind: "expense", id: e.id, name: e.description })),
  ].filter((ch) => ch.date >= t && ch.date < soon);
  const upcoming = due
    .sort((a, b) => b.amount - a.amount)
    .slice(0, UPCOMING_MAX)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const future = months.filter((m) => m.kind === "future");
  const scheduled = round2(future.reduce((a, m) => a + m.subscriptions + m.contracts + m.expenses, 0));
  const estimate = round2(future.reduce((a, m) => a + m.estimate, 0));
  return { currency, months, typical, upcoming, ahead: { scheduled, estimate, total: round2(scheduled + estimate) }, otherCurrencies };
}

export interface BudgetOutlook {
  spent: number;
  committed: number;
  /** The period's last day. */
  periodEnd: Date;
  /** Where the period should end: committed plus the usual everyday spending still to come. */
  projected: number;
  estimate: number;
  ratio: number;
  level: BudgetLevel;
}

/**
 * Where a budget should end its period. Starts from what the budgets page
 * already counts as committed, and adds, for each month left in the period,
 * the usual in-scope spending not entered yet.
 */
export function budgetOutlook(
  b: BudgetLike,
  expenses: BudgetExpense[],
  subscriptionsMonthly: number,
  now: Date,
  since: Date | null,
): BudgetOutlook {
  const progress = budgetProgress(b, expenses, subscriptionsMonthly, now);
  const inScope = expenses.filter((e) => e.currency === b.currency && countsExpense(b, e));
  const typical = typicalMonth(inScope, now, since);
  const period = periodOf(b.period, now);
  let estimate = 0;
  if (typical) {
    for (let d = firstOfMonth(monthOf(today(now))); d < period.end; d = addMonths(d, 1)) {
      const m = monthOf(d);
      const entered = inScope.filter((e) => monthOf(e.expenseDate) === m).reduce((a, e) => a + e.amount, 0);
      estimate += Math.max(0, typical.amount - entered);
    }
  }
  const projected = round2(progress.committed + estimate);
  const ratio = b.amount > 0 ? projected / b.amount : 0;
  return {
    spent: progress.spent,
    committed: progress.committed,
    periodEnd: new Date(period.end.getTime() - DAY),
    projected,
    estimate: round2(estimate),
    ratio,
    level: projected > b.amount ? "over" : ratio * 100 >= b.warnAt ? "warning" : "ok",
  };
}
