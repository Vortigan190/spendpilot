// The renewals outlook: the next twelve months of quarterly, half-yearly and
// yearly renewals, the ones worth deciding on before they charge. Monthly
// plans renew every month and are summed apart, so they don't drown the rest.
// Pure, so every rule is unit-tested. Dates are calendar days (UTC midnight).
import { subscriptionCharges, type ForecastSub } from "@/server/forecast/rules";
import { isReviewed } from "@/server/services/health-scorer";
import { round2, toMonthly } from "@/server/services/spend";
import type { BillingCycle } from "@/types";

export const OUTLOOK_MONTHS = 12;
/** Renewals this close are the ones to decide on now: notice periods and budget talks take weeks. */
export const DECIDE_DAYS = 90;
const LONG_CYCLES = new Set<BillingCycle>(["QUARTERLY", "SEMI_ANNUAL", "ANNUAL"]);

export interface RenewalSub extends ForecastSub {
  logoUrl: string | null;
  ownerName: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  reviewedAt: Date | null;
  ownerId: string | null;
  categoryId: string | null;
}

export interface Renewal {
  id: string;
  name: string;
  logoUrl: string | null;
  /** "YYYY-MM-DD" */
  date: string;
  amount: number;
  billingCycle: BillingCycle;
  ownerName: string | null;
  reviewed: boolean;
}

export interface RenewalMonth {
  /** "YYYY-MM" */
  key: string;
  total: number;
  renewals: Renewal[];
}

export interface RenewalOutlook {
  currency: string;
  months: RenewalMonth[];
  total: number;
  count: number;
  /** Renewing within DECIDE_DAYS and not reviewed yet. */
  toReview: number;
  next30: { count: number; total: number };
  byCategory: { name: string | null; color: string | null; total: number }[];
  /** Monthly plans, renewing every month: how many and what a month of them costs. */
  monthly: { count: number; total: number };
}

const dayOf = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addMonthsUTC = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));

export function buildOutlook(subs: RenewalSub[], currency: string, now: Date = new Date()): RenewalOutlook {
  const today = dayOf(now);
  const firstMonth = addMonthsUTC(today, 0);
  const end = addMonthsUTC(firstMonth, OUTLOOK_MONTHS);
  const in30 = new Date(today.getTime() + 30 * 86_400_000);
  const decideBy = new Date(today.getTime() + (DECIDE_DAYS + 1) * 86_400_000);
  const same = (s: { currency: string }) => s.currency.toUpperCase() === currency.toUpperCase();

  const months: RenewalMonth[] = Array.from({ length: OUTLOOK_MONTHS }, (_, i) => ({
    key: addMonthsUTC(firstMonth, i).toISOString().slice(0, 7),
    total: 0,
    renewals: [],
  }));
  const byKey = new Map(months.map((m) => [m.key, m]));
  const categories = new Map<string, { name: string | null; color: string | null; total: number }>();
  let toReview = 0;
  const next30 = { count: 0, total: 0 };

  for (const s of subs) {
    if (!same(s) || !LONG_CYCLES.has(s.billingCycle) || !s.nextRenewalDate) continue;
    for (const charge of subscriptionCharges(s, today, end)) {
      const month = byKey.get(ymd(charge.date).slice(0, 7));
      if (!month) continue;
      // Reviewed recently: someone already decided to keep it for this renewal.
      const reviewed = isReviewed(s, now);
      month.renewals.push({
        id: s.id,
        name: s.name,
        logoUrl: s.logoUrl,
        date: ymd(charge.date),
        amount: charge.amount,
        billingCycle: s.billingCycle,
        ownerName: s.ownerName,
        reviewed,
      });
      month.total += charge.amount;
      const cat = categories.get(s.categoryId ?? "") ?? { name: s.categoryName, color: s.categoryColor, total: 0 };
      cat.total += charge.amount;
      categories.set(s.categoryId ?? "", cat);
      if (charge.date < in30) {
        next30.count += 1;
        next30.total += charge.amount;
      }
      if (charge.date < decideBy && !reviewed) toReview += 1;
    }
  }

  for (const m of months) {
    m.total = round2(m.total);
    m.renewals.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  }
  const monthlyPlans = subs.filter((s) => same(s) && s.billingCycle === "MONTHLY" && subscriptionCharges(s, today, end).length > 0);

  return {
    currency,
    months,
    total: round2(months.reduce((sum, m) => sum + m.total, 0)),
    count: months.reduce((sum, m) => sum + m.renewals.length, 0),
    toReview,
    next30: { count: next30.count, total: round2(next30.total) },
    byCategory: [...categories.values()].map((c) => ({ ...c, total: round2(c.total) })).sort((a, b) => b.total - a.total),
    monthly: { count: monthlyPlans.length, total: round2(monthlyPlans.reduce((sum, s) => sum + toMonthly(s.amount, s.billingCycle), 0)) },
  };
}
