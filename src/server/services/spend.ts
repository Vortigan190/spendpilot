import { dominantCurrency } from "@/lib/currency";
import type { BillingCycle, SpendItem, SubscriptionStatus } from "@/types";

export { dominantCurrency };

const MONTHLY_FACTOR: Record<BillingCycle, number> = {
  MONTHLY: 1,
  QUARTERLY: 1 / 3,
  SEMI_ANNUAL: 1 / 6,
  ANNUAL: 1 / 12,
  ONE_TIME: 0, // not recurring: never part of the monthly run-rate
  USAGE_BASED: 1, // amount is the user's monthly estimate
  CUSTOM: 1,
};

/** Normalize a charge to its monthly equivalent, rounded to cents. */
export function toMonthly(amount: number, cycle: BillingCycle): number {
  return round2(amount * MONTHLY_FACTOR[cycle]);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const NEVER_COUNTED: SubscriptionStatus[] = ["PAUSED", "PENDING_REVIEW"];

/** Does this subscription count toward spend at `at` (end of a period)? */
export function isCountedAt(item: Pick<SpendItem, "status" | "createdAt" | "archivedAt" | "cancelledAt">, at: Date): boolean {
  if (NEVER_COUNTED.includes(item.status)) return false;
  if (item.createdAt > at) return false;
  if (item.archivedAt && item.archivedAt <= at) return false;
  if (item.cancelledAt) return item.cancelledAt > at;
  return item.status !== "CANCELLED";
}

export function monthlyTotal(items: SpendItem[], at: Date = new Date()): number {
  return round2(
    items
      .filter((i) => isCountedAt(i, at))
      .reduce((sum, i) => sum + toMonthly(i.amount, i.billingCycle), 0),
  );
}

export interface MonthPoint {
  month: string; // "2026-11"
  label: string; // "Nov"
  total: number;
}

function endOfMonth(year: number, month: number): Date {
  return new Date(year, month + 1, 0, 23, 59, 59, 999);
}

/** Monthly run-rate for the last `months` months, oldest first. */
export function spendSeries(
  items: SpendItem[],
  months = 6,
  now: Date = new Date(),
): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let back = months - 1; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const isCurrent = back === 0;
    const at = isCurrent ? now : endOfMonth(d.getFullYear(), d.getMonth());
    points.push({
      month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en-US", { month: "short" }),
      total: monthlyTotal(items, at),
    });
  }
  return points;
}

/** Month-over-month change as a fraction (0.12 = +12%). null when no baseline. */
export function monthOverMonth(series: MonthPoint[]): number | null {
  if (series.length < 2) return null;
  const prev = series[series.length - 2].total;
  const cur = series[series.length - 1].total;
  if (prev === 0) return null;
  return (cur - prev) / prev;
}

export interface CategorySlice {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
  count: number;
}

export function categoryBreakdown(
  items: (SpendItem & { categoryName: string | null; categoryColor: string | null })[],
  at: Date = new Date(),
): CategorySlice[] {
  const map = new Map<string, CategorySlice>();
  for (const i of items) {
    if (!isCountedAt(i, at)) continue;
    const key = i.categoryId ?? "none";
    const slice = map.get(key) ?? {
      categoryId: i.categoryId,
      name: i.categoryName ?? "Uncategorized",
      color: i.categoryColor ?? "#94a3b8",
      total: 0,
      count: 0,
    };
    slice.total = round2(slice.total + toMonthly(i.amount, i.billingCycle));
    slice.count += 1;
    map.set(key, slice);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export interface CancelledSavings {
  /** What the cancelled subscriptions used to cost in a year, added up. */
  yearly: number;
  count: number;
}

/**
 * What cancelling has saved: subscriptions cancelled in the last `days` days,
 * at what they cost a year. One-off purchases were never a running cost and
 * rows in another currency are never converted, so neither counts.
 */
export function cancelledSavings(
  items: (Pick<SpendItem, "amount" | "billingCycle" | "status" | "cancelledAt"> & { currency?: string })[],
  currency: string,
  days = 365,
  now: Date = new Date(),
): CancelledSavings {
  const since = now.getTime() - days * 86_400_000;
  let yearly = 0;
  let count = 0;
  for (const i of items) {
    if (i.status !== "CANCELLED" || !i.cancelledAt) continue;
    const at = i.cancelledAt.getTime();
    if (at > now.getTime() || at <= since) continue;
    if ((i.currency ?? currency).toUpperCase() !== currency.toUpperCase()) continue;
    const monthly = toMonthly(i.amount, i.billingCycle);
    if (monthly <= 0) continue;
    yearly += monthly * 12;
    count += 1;
  }
  return { yearly: round2(yearly), count };
}

/** Active subscriptions renewing today or in the next `days` calendar days, soonest first. */
export function upcomingRenewals<T extends SpendItem>(
  items: T[],
  days: number,
  now: Date = new Date(),
): T[] {
  return items
    .filter((i) => {
      if (!isCountedAt(i, now) || i.nextRenewalDate === null) return false;
      const d = daysUntil(i.nextRenewalDate, now);
      return d >= 0 && d <= days;
    })
    .sort((a, b) => a.nextRenewalDate!.getTime() - b.nextRenewalDate!.getTime());
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000);
}
