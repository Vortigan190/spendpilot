// The monthly report: what a closed month cost and what's coming. Built once
// from the data, stored as plain numbers and names (JSON), and drawn as a PDF
// in each reader's language. Pure, so every figure is unit-tested.
import { budgetProgress, type BudgetLike, type BudgetLevel, type BudgetPeriod } from "@/server/budgets/rules";
import { addMonths, termOf } from "@/server/contracts/rules";
import {
  buildForecast,
  monthOf,
  subscriptionCharges,
  type ForecastContract,
  type ForecastExpense,
  type ForecastSub,
} from "@/server/forecast/rules";
import { isCountedAt, toMonthly } from "@/server/services/spend";
import type { BillingCycle } from "@/types";

export const REPORT_VERSION = 1;
export const TREND_MONTHS = 6;
export const TOP_PAYEES = 8;
/** How far after the month the contract deadlines look. */
export const DEADLINE_DAYS = 60;

export interface ReportExpense extends ForecastExpense {
  supplierName: string | null;
  departmentName: string | null;
  dueDate: Date | null;
}

export interface ReportBudget extends BudgetLike {
  id: string;
  name: string;
}

export interface ReportPrice {
  subscriptionId: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  detectedAt: Date;
}

export interface ReportInput {
  /** "2026-10" */
  period: string;
  /** When the report is made. */
  now: Date;
  orgName: string;
  currency: string;
  subscriptions: ForecastSub[];
  prices: ReportPrice[];
  /** From six months before the period to the end of the month after it. */
  expenses: ReportExpense[];
  contracts: ForecastContract[];
  budgets: ReportBudget[];
  since: Date | null;
}

export interface MonthlyReport {
  version: typeof REPORT_VERSION;
  period: string;
  generatedAt: string;
  orgName: string;
  currency: string;
  /** Rows of the month in other currencies, left out. */
  otherCurrencies: number;
  total: number;
  subscriptions: number;
  expenses: number;
  expenseCount: number;
  previous: number | null;
  /** Against the month before, 0.12 = +12%; null when it cost nothing. */
  change: number | null;
  trend: { month: string; subscriptions: number; expenses: number }[];
  categories: { category: string; amount: number; count: number }[];
  /** name null = no department. */
  departments: { name: string | null; amount: number }[];
  payees: { name: string; kind: "supplier" | "subscription"; amount: number }[];
  subs: {
    active: number;
    /** Their monthly run-rate at the end of the month. */
    monthly: number;
    added: string[];
    ended: string[];
    /** Monthly equivalents before and after. */
    priceUps: { name: string; from: number; to: number }[];
    /** Quarterly, half-yearly and yearly charges of the next month. */
    renewingNext: { name: string; date: string; amount: number }[];
  };
  budgets: { name: string; period: BudgetPeriod; amount: number; spent: number; ratio: number; level: BudgetLevel; currency: string }[];
  deadlines: { title: string; kind: "notice" | "ending"; date: string }[];
  /** Expenses of the month or before, still not paid when the report was made. */
  unpaid: { count: number; amount: number; overdue: number };
  next: { month: string; scheduled: number; estimate: number; total: number } | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const firstOf = (key: string) => new Date(`${key}-01T00:00:00Z`);
const DAY = 86_400_000;
const UNPAID = new Set(["PLANNED", "INVOICED", "PARTIALLY_PAID"]);
const LONG_CYCLES = new Set<BillingCycle>(["QUARTERLY", "SEMI_ANNUAL", "ANNUAL", "ONE_TIME"]);

export const isPeriod = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

/** The month's bounds, and its last day at noon local time (the rules read the local calendar). */
export function periodBounds(period: string) {
  const start = firstOf(period);
  const end = addMonths(start, 1);
  const lastDay = new Date(end.getTime() - DAY).getUTCDate();
  return { start, end, asOf: new Date(start.getUTCFullYear(), start.getUTCMonth(), lastDay, 12), endInstant: new Date(end.getTime() - 1) };
}

/** Complete months from the first one with data to last month, newest first, at most `max`. */
export function reportPeriods(firstData: Date | null, now: Date, max = 12): string[] {
  if (!firstData) return [];
  const first = monthOf(new Date(Date.UTC(firstData.getUTCFullYear(), firstData.getUTCMonth(), 1)));
  const out: string[] = [];
  for (let d = addMonths(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)), -1); out.length < max; d = addMonths(d, -1)) {
    const key = monthOf(d);
    if (key < first) break;
    out.push(key);
  }
  return out;
}

function sumBy<T>(rows: T[], key: (r: T) => string | null, amount: (r: T) => number) {
  const map = new Map<string | null, { amount: number; count: number }>();
  for (const r of rows) {
    const k = key(r);
    const cur = map.get(k) ?? { amount: 0, count: 0 };
    map.set(k, { amount: cur.amount + amount(r), count: cur.count + 1 });
  }
  return [...map.entries()].map(([k, v]) => ({ key: k, amount: round2(v.amount), count: v.count })).sort((a, b) => b.amount - a.amount);
}

export function buildMonthlyReport(input: ReportInput): MonthlyReport {
  const { period, currency } = input;
  const { start, end, asOf, endInstant } = periodBounds(period);
  const inMonth = (d: Date, from = start, to = end) => d >= from && d < to;

  const live = input.expenses.filter((e) => e.status !== "CANCELLED");
  const expenses = live.filter((e) => e.currency === currency);
  const subs = input.subscriptions.filter((s) => s.currency === currency);
  const charges = (from: Date, to: Date) => subs.flatMap((s) => subscriptionCharges(s, from, to));

  const trend = Array.from({ length: TREND_MONTHS }, (_, i) => {
    const from = addMonths(start, i - TREND_MONTHS + 1);
    const to = addMonths(from, 1);
    return {
      month: monthOf(from),
      subscriptions: round2(charges(from, to).reduce((a, c) => a + c.amount, 0)),
      expenses: round2(expenses.filter((e) => inMonth(e.expenseDate, from, to)).reduce((a, e) => a + e.amount, 0)),
    };
  });
  const cur = trend[trend.length - 1];
  const before = trend[trend.length - 2];
  const total = round2(cur.subscriptions + cur.expenses);
  const previous = before ? round2(before.subscriptions + before.expenses) : null;

  const monthExpenses = expenses.filter((e) => inMonth(e.expenseDate));
  const monthCharges = charges(start, end);
  const otherCurrencies =
    live.filter((e) => e.currency !== currency && inMonth(e.expenseDate)).length +
    input.subscriptions.filter((s) => s.currency !== currency && subscriptionCharges(s, start, end).length > 0).length;

  const payees = [
    ...sumBy(monthExpenses.filter((e) => e.supplierName), (e) => e.supplierName, (e) => e.amount).map((p) => ({ name: p.key!, kind: "supplier" as const, amount: p.amount })),
    ...sumBy(monthCharges, (c) => c.name, (c) => c.amount).map((p) => ({ name: p.key!, kind: "subscription" as const, amount: p.amount })),
  ]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, TOP_PAYEES);

  // Subscriptions at the end of the month.
  const counted = input.subscriptions.filter((s) => !(s.archivedAt && s.archivedAt <= endInstant) && isCountedAt(s, endInstant));
  const names = new Map(input.subscriptions.map((s) => [s.id, s.name]));
  const priceUps: MonthlyReport["subs"]["priceUps"] = [];
  const bySub = new Map<string, ReportPrice[]>();
  for (const p of [...input.prices].sort((a, b) => a.detectedAt.getTime() - b.detectedAt.getTime())) {
    const list = bySub.get(p.subscriptionId) ?? [];
    const prev = list[list.length - 1];
    if (prev && prev.currency === p.currency && inMonth(p.detectedAt)) {
      const from = toMonthly(prev.amount, prev.billingCycle);
      const to = toMonthly(p.amount, p.billingCycle);
      if (to > from) priceUps.push({ name: names.get(p.subscriptionId) ?? "", from, to });
    }
    bySub.set(p.subscriptionId, [...list, p]);
  }
  const nextStart = end;
  const nextEnd = addMonths(end, 1);

  // Budgets as they stood on the month's last day.
  const runRate = (cur: string) =>
    round2(counted.filter((s) => s.currency === cur).reduce((a, s) => a + toMonthly(s.amount, s.billingCycle), 0));
  const budgets = input.budgets.map((b) => {
    const p = budgetProgress(b, live, runRate(b.currency), asOf);
    return { name: b.name, period: b.period, amount: b.amount, spent: p.spent, ratio: p.ratio, level: p.level, currency: b.currency };
  });

  // Contract deadlines in the two months after.
  const horizon = new Date(endInstant.getTime() + DEADLINE_DAYS * DAY);
  const deadlines: MonthlyReport["deadlines"] = [];
  for (const c of input.contracts) {
    const term = termOf(c, asOf);
    if (term.noticeBy && !c.cancelledAt && term.noticeBy > endInstant && term.noticeBy <= horizon) {
      deadlines.push({ title: c.title, kind: "notice", date: ymd(term.noticeBy) });
    }
    if (term.termEnd && (!c.autoRenew || c.cancelledAt) && term.termEnd > endInstant && term.termEnd <= horizon) {
      deadlines.push({ title: c.title, kind: "ending", date: ymd(term.termEnd) });
    }
  }
  deadlines.sort((a, b) => a.date.localeCompare(b.date));

  const unpaid = expenses.filter((e) => UNPAID.has(e.status) && e.expenseDate < end);
  const outlook = buildForecast({
    now: asOf,
    horizon: 1,
    currency,
    subscriptions: input.subscriptions,
    contracts: input.contracts,
    expenses: input.expenses,
    since: input.since,
  }).months.find((m) => m.kind === "future");

  return {
    version: REPORT_VERSION,
    period,
    generatedAt: input.now.toISOString(),
    orgName: input.orgName,
    currency,
    otherCurrencies,
    total,
    subscriptions: cur.subscriptions,
    expenses: cur.expenses,
    expenseCount: monthExpenses.length,
    previous,
    change: previous ? (total - previous) / previous : null,
    trend,
    categories: sumBy(monthExpenses, (e) => e.category, (e) => e.amount).map((c) => ({ category: c.key!, amount: c.amount, count: c.count })),
    departments: sumBy(monthExpenses, (e) => e.departmentName, (e) => e.amount).map((d) => ({ name: d.key, amount: d.amount })),
    payees,
    subs: {
      active: counted.length,
      monthly: runRate(currency),
      added: input.subscriptions.filter((s) => inMonth(s.createdAt) && isCountedAt(s, endInstant)).map((s) => s.name),
      ended: [
        ...new Set(
          input.subscriptions.filter((s) => (s.cancelledAt && inMonth(s.cancelledAt)) || (s.archivedAt && inMonth(s.archivedAt))).map((s) => s.name),
        ),
      ],
      priceUps,
      renewingNext: subs
        .filter((s) => LONG_CYCLES.has(s.billingCycle))
        .flatMap((s) => subscriptionCharges(s, nextStart, nextEnd))
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .map((c) => ({ name: c.name, date: ymd(c.date), amount: c.amount })),
    },
    budgets,
    deadlines,
    unpaid: {
      count: unpaid.length,
      amount: round2(unpaid.reduce((a, e) => a + e.amount, 0)),
      overdue: unpaid.filter((e) => e.dueDate && e.dueDate < input.now).length,
    },
    next: outlook
      ? {
          month: outlook.month,
          scheduled: round2(outlook.subscriptions + outlook.contracts + outlook.expenses),
          estimate: outlook.estimate,
          total: outlook.total,
        }
      : null,
  };
}
