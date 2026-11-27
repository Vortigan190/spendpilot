// The payment calendar: what falls on which day. Built from the same rules as
// the forecast (when a subscription charges, when a contract bills), plus the
// deadlines a forecast has no use for: the last day to cancel a contract, the
// day a trial turns into a charge. Pure, so every rule is unit-tested. Dates
// are calendar days (UTC midnight).
import { ymd, type CalendarEvent, type CalendarKind, type CalendarSummary } from "@/lib/calendar";
import { termOf } from "@/server/contracts/rules";
import { contractCharges, dayOf, subscriptionCharges, type ForecastContract, type ForecastSub } from "@/server/forecast/rules";

export interface CalendarExpense {
  id: string;
  description: string;
  amount: number;
  currency: string;
  expenseDate: Date;
  dueDate: Date | null;
  status: "PLANNED" | "INVOICED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
}

export interface CalendarInput {
  now: Date;
  /** First day shown (included) and the day after the last one (excluded). */
  from: Date;
  to: Date;
  subscriptions: ForecastSub[];
  contracts: ForecastContract[];
  expenses: CalendarExpense[];
}

const today = (now: Date) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

/** Cycles with a real charge date. Usage-based and custom ones have none to show. */
const DATED_CYCLES = new Set(["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL", "ONE_TIME"]);
const OPEN_EXPENSE = new Set(["PLANNED", "INVOICED", "PARTIALLY_PAID"]);

export function buildCalendar(input: CalendarInput): CalendarEvent[] {
  const { now, from, to } = input;
  const t = today(now);
  const inRange = (d: Date) => d >= from && d < to;
  const events: CalendarEvent[] = [];

  for (const s of input.subscriptions) {
    if (!s.nextRenewalDate || !DATED_CYCLES.has(s.billingCycle)) continue;
    const firstCharge = ymd(dayOf(s.nextRenewalDate));
    for (const charge of subscriptionCharges(s, from, to)) {
      const date = ymd(charge.date);
      // A trial's next date is the day it starts costing; later ones are ordinary renewals.
      const kind: CalendarKind = s.status === "TRIAL" && date === firstCharge ? "trial" : "renewal";
      events.push({ id: `${kind}:${s.id}:${date}`, date, kind, title: s.name, amount: charge.amount, currency: s.currency, href: `/subscriptions/${s.id}`, overdue: false });
    }
  }

  for (const c of input.contracts) {
    // Payments from today on: before that, what was paid is among the expenses.
    const start = t > from ? t : from;
    for (const charge of contractCharges(c, start, to)) {
      const date = ymd(charge.date);
      events.push({ id: `contract:${c.id}:${date}`, date, kind: "contract", title: c.title, amount: charge.amount, currency: c.currency, href: "/contracts", overdue: false });
    }
    const term = termOf(c, now);
    if (term.noticeBy && inRange(term.noticeBy)) {
      const date = ymd(term.noticeBy);
      events.push({ id: `notice:${c.id}:${date}`, date, kind: "notice", title: c.title, amount: null, currency: null, href: "/contracts", overdue: false });
    }
    // An end worth marking: the contract stops there (it doesn't renew, or notice was given).
    const stops = !!term.termEnd && (!c.autoRenew || !!c.cancelledAt) && term.state !== "ended";
    if (stops && inRange(term.termEnd!)) {
      const date = ymd(term.termEnd!);
      events.push({ id: `contractEnd:${c.id}:${date}`, date, kind: "contractEnd", title: c.title, amount: null, currency: null, href: "/contracts", overdue: false });
    }
  }

  for (const e of input.expenses) {
    if (!OPEN_EXPENSE.has(e.status)) continue;
    const due = dayOf(e.dueDate ?? e.expenseDate);
    if (!inRange(due)) continue;
    const date = ymd(due);
    events.push({
      id: `expense:${e.id}:${date}`,
      date,
      kind: "expense",
      title: e.description,
      amount: e.amount,
      currency: e.currency,
      href: `/expenses?q=${encodeURIComponent(e.description)}`,
      overdue: due < t,
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || (b.amount ?? -1) - (a.amount ?? -1) || a.title.localeCompare(b.title));
}

function byCurrency(events: CalendarEvent[]): { currency: string; amount: number }[] {
  const sums = new Map<string, number>();
  for (const e of events) {
    if (e.amount === null || !e.currency) continue;
    sums.set(e.currency, (sums.get(e.currency) ?? 0) + e.amount);
  }
  return [...sums.entries()].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })).sort((a, b) => b.amount - a.amount);
}

export function summarize(events: CalendarEvent[], now: Date): CalendarSummary {
  const t = ymd(today(now));
  return {
    due: byCurrency(events.filter((e) => e.date >= t || e.overdue)),
    total: byCurrency(events),
    renewals: events.filter((e) => e.kind === "renewal" || e.kind === "trial").length,
    deadlines: events.filter((e) => e.kind === "notice" || e.kind === "contractEnd").length,
    overdue: events.filter((e) => e.overdue).length,
  };
}
