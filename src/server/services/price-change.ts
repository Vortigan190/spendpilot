// Price hike detection (spec §1.2, Pro). Pure: given the price we had and
// the price we just saw, decide whether it really changed and how loudly to
// say so. Prices are compared as monthly equivalents, so moving from monthly
// to annual billing isn't read as a 12x rise.
import { money, type AlertCopy } from "@/server/alerts/copy";
import { formatMoney } from "@/lib/formatters";
import { round2, toMonthly } from "@/server/services/spend";
import type { BillingCycle } from "@/types";

export interface PriceSnapshot {
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
}

export interface PriceChange {
  direction: "up" | "down";
  /** Monthly equivalents, so cycles are comparable. */
  monthlyBefore: number;
  monthlyAfter: number;
  /** Monthly difference, always positive. */
  deltaMonthly: number;
  /** Share of the old price, always positive: 0.2 = 20%. */
  ratio: number;
  severity: "INFO" | "WARNING" | "CRITICAL";
}

/** Below these, it's rounding, tax or exchange-rate noise, not a price change. */
const MIN_RATIO = 0.02;
const MIN_DELTA_MONTHLY = 0.5;

/** A jump this big is usually a misread receipt, not a price list. */
export const IMPLAUSIBLE_RATIO = 5;

function severityFor(ratio: number, deltaMonthly: number): PriceChange["severity"] {
  if (ratio >= 0.5 || deltaMonthly >= 100) return "CRITICAL";
  if (ratio >= 0.1 || deltaMonthly >= 20) return "WARNING";
  return "INFO";
}

/**
 * What changed between two prices, or null when there is nothing to report:
 * different currencies (not comparable), a cycle with no monthly equivalent
 * (one-off charges), or a difference too small to matter.
 */
export function comparePrices(before: PriceSnapshot, after: PriceSnapshot): PriceChange | null {
  if (before.currency.toUpperCase() !== after.currency.toUpperCase()) return null;
  const monthlyBefore = toMonthly(before.amount, before.billingCycle);
  const monthlyAfter = toMonthly(after.amount, after.billingCycle);
  if (monthlyBefore <= 0 || monthlyAfter <= 0) return null;

  const delta = round2(monthlyAfter - monthlyBefore);
  const ratio = Math.abs(delta) / monthlyBefore;
  if (Math.abs(delta) < MIN_DELTA_MONTHLY || ratio < MIN_RATIO) return null;

  return {
    direction: delta > 0 ? "up" : "down",
    monthlyBefore,
    monthlyAfter,
    deltaMonthly: Math.abs(delta),
    ratio,
    severity: severityFor(ratio, Math.abs(delta)),
  };
}

/**
 * Whether a price read off a receipt can be trusted enough to update the
 * tracked amount by itself. Anything else is reported and left to a person.
 */
export function trustAutoUpdate(change: PriceChange, confidence: number | null | undefined): boolean {
  return (confidence ?? 0) >= 0.75 && change.ratio < IMPLAUSIBLE_RATIO;
}

export interface PriceAlertCopy {
  dedupeKey: string;
  severity: PriceChange["severity"];
  title: string;
  message: string;
  copy: AlertCopy;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** The alert for a price increase. Only increases are worth interrupting someone. */
export function priceIncreaseAlert(
  sub: { id: string; name: string },
  before: PriceSnapshot,
  after: PriceSnapshot,
  change: PriceChange,
  opts: { detectedAt: Date; source: "receipt" | "manual"; tracked: boolean },
): PriceAlertCopy {
  const pct = Math.round(change.ratio * 100);
  const was = formatMoney(before.amount, before.currency, { cents: true });
  const now = formatMoney(after.amount, after.currency, { cents: true });
  const perMonth = formatMoney(change.deltaMonthly, after.currency, { cents: true });
  const yearly = formatMoney(round2(change.deltaMonthly * 12), after.currency);

  const where =
    opts.source === "receipt"
      ? opts.tracked
        ? "Found on a receipt, and the tracked price now matches it."
        : "Found on a receipt. The tracked price is unchanged: check it and update it if it's right."
      : "";

  return {
    // One alert per subscription per price, so a re-scan doesn't repeat it.
    dedupeKey: `price:${sub.id}:${ymd(opts.detectedAt)}:${after.amount}${after.currency}`,
    severity: change.severity,
    title: `${sub.name} went up ${pct}%: ${was} → ${now}`,
    message: `That's ${perMonth} more a month, ${yearly} a year.${where ? ` ${where}` : ""} Worth checking whether the plan still fits.`,
    copy: {
      key: opts.source === "receipt" ? (opts.tracked ? "priceUpReceiptTracked" : "priceUpReceipt") : "priceUp",
      params: {
        name: sub.name,
        pct,
        was: money(before.amount, before.currency),
        now: money(after.amount, after.currency),
        perMonth: money(change.deltaMonthly, after.currency),
        yearly: money(round2(change.deltaMonthly * 12), after.currency, false),
      },
    },
  };
}
