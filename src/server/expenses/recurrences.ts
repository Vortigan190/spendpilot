// Recurring charges hiding in the expenses already on file: the same supplier
// (or the same wording) coming back at a steady rhythm for a similar amount.
// Pure, so the rules are testable without a database.
import type { BillingCycle } from "@/types";

export interface RecurrenceExpense {
  id: string;
  description: string;
  /** The supplier's name, when the expense has one. Preferred over the wording. */
  supplierName: string | null;
  amount: number;
  currency: string;
  expenseDate: Date;
}

export interface RecurrenceCandidate {
  /** What the subscription would be called: the supplier, or the cleaned wording. */
  name: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  lastDate: Date;
  nextEstimate: Date;
  occurrences: number;
  /** 0–1: how steady the rhythm and the amounts are. */
  confidence: number;
  expenseIds: string[];
}

/** Day-gap bands for each rhythm, and how many charges are proof enough. */
const CYCLES: { cycle: BillingCycle; min: number; max: number; days: number; needed: number }[] = [
  { cycle: "MONTHLY", min: 24, max: 38, days: 30, needed: 3 },
  { cycle: "QUARTERLY", min: 76, max: 107, days: 91, needed: 3 },
  { cycle: "SEMI_ANNUAL", min: 150, max: 215, days: 182, needed: 2 },
  { cycle: "ANNUAL", min: 300, max: 430, days: 365, needed: 2 },
];

/** How far an amount may drift from the middle one and still be "the same charge". */
const AMOUNT_DRIFT = 0.2;

const DAY = 86_400_000;

/**
 * The wording without the parts that change at every invoice: numbers, dates,
 * months. "Fattura n. 1042 - AWS novembre" and "Fattura n. 1136 - AWS dicembre"
 * both become "fattura n aws".
 */
const MONTHS =
  /\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|january|february|march|april|may|june|july|august|september|october|november|december|gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic|jan|jun|jul|aug|sep|oct|dec)\b/g;

export function recurrenceKey(e: Pick<RecurrenceExpense, "description" | "supplierName">): string {
  const base = e.supplierName?.trim() || e.description;
  return base
    .toLowerCase()
    .replace(MONTHS, " ")
    .replace(/[0-9]+/g, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** One group of charges with the same key, read for a rhythm. */
function readGroup(expenses: RecurrenceExpense[]): RecurrenceCandidate | null {
  // One charge per day: an invoice and its reminder on the same day are one event.
  const byDay = new Map<string, RecurrenceExpense>();
  for (const e of [...expenses].sort((a, b) => a.expenseDate.getTime() - b.expenseDate.getTime())) {
    byDay.set(e.expenseDate.toISOString().slice(0, 10), e);
  }
  const events = [...byDay.values()];
  if (events.length < 2) return null;

  // Currencies must agree: a euro charge and a dollar one are not the same subscription.
  const currency = events[events.length - 1].currency;
  if (!events.every((e) => e.currency === currency)) return null;

  // Amounts must stay near the middle one.
  const mid = median(events.map((e) => e.amount));
  if (mid <= 0 || !events.every((e) => Math.abs(e.amount - mid) <= mid * AMOUNT_DRIFT)) return null;

  const gaps = events.slice(1).map((e, i) => (e.expenseDate.getTime() - events[i].expenseDate.getTime()) / DAY);
  const gapMid = median(gaps);
  const fit = CYCLES.find((c) => gapMid >= c.min && gapMid <= c.max);
  if (!fit || events.length < fit.needed) return null;
  // Every gap must sit in the band, not only the middle one: a cluster of
  // random charges can average out to "monthly" without being monthly.
  if (!gaps.every((g) => g >= fit.min && g <= fit.max)) return null;

  const last = events[events.length - 1];
  const spread = Math.max(...gaps) - Math.min(...gaps);
  const confidence = Math.min(0.95, 0.5 + events.length * 0.1 - (spread / fit.days) * 0.3);
  const name = (last.supplierName?.trim() || last.description.trim()).slice(0, 80);
  return {
    name,
    amount: last.amount,
    currency,
    billingCycle: fit.cycle,
    lastDate: last.expenseDate,
    nextEstimate: new Date(last.expenseDate.getTime() + Math.round(gapMid) * DAY),
    occurrences: events.length,
    confidence: Math.max(0.3, Number(confidence.toFixed(2))),
    expenseIds: events.map((e) => e.id),
  };
}

/** Every recurring charge found in the given expenses, strongest first. */
export function findRecurrences(expenses: RecurrenceExpense[]): RecurrenceCandidate[] {
  const groups = new Map<string, RecurrenceExpense[]>();
  for (const e of expenses) {
    const key = recurrenceKey(e);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const out: RecurrenceCandidate[] = [];
  for (const group of groups.values()) {
    const candidate = readGroup(group);
    if (candidate) out.push(candidate);
  }
  return out.sort((a, b) => b.confidence - a.confidence || b.amount - a.amount);
}
