// Amounts in other currencies, brought into the workspace's own for totals.
// Rates are the ECB's daily euro reference rates (1 EUR = rate units of the
// currency). Pure: rates in, amounts out. A row is never changed, only the
// figure that goes into a sum; every screen keeps showing each row as entered.

export interface FxRates {
  /** The day the rates are for, YYYY-MM-DD. */
  date: string;
  /** Units of each currency for one euro. EUR itself is 1. */
  perEuro: Record<string, number>;
}

/** Currencies offered in the forms and as the workspace's own. */
export const CURRENCIES = ["EUR", "USD", "GBP", "CHF"] as const;
export type Currency = (typeof CURRENCIES)[number];
export const isCurrency = (s: string): s is Currency => (CURRENCIES as readonly string[]).includes(s);

const round2 = (n: number) => Math.round(n * 100) / 100;

/** null when a rate is missing: the caller leaves the amount out and says so, never guesses. */
export function convert(amount: number, from: string, to: string, rates: FxRates | null): number | null {
  const a = from.toUpperCase();
  const b = to.toUpperCase();
  if (a === b) return amount;
  const fromRate = a === "EUR" ? 1 : rates?.perEuro[a];
  const toRate = b === "EUR" ? 1 : rates?.perEuro[b];
  if (!fromRate || !toRate) return null;
  return round2((amount / fromRate) * toRate);
}

export interface FxNote {
  /** The currency the totals are in. */
  currency: string;
  /** Rows in another currency that were converted, and the day of the rates used. */
  converted: number;
  ratesDate: string | null;
  /** Rows left out of the totals because no rate was available. */
  excluded: number;
}

/**
 * The same rows with their amount in `main`, for the functions that add
 * amounts up. Rows that can't be converted are dropped and counted.
 */
export function inCurrency<T extends { amount: number; currency: string }>(rows: T[], main: string, rates: FxRates | null): { rows: T[]; note: FxNote } {
  const out: T[] = [];
  let converted = 0;
  let excluded = 0;
  for (const row of rows) {
    if (row.currency.toUpperCase() === main.toUpperCase()) {
      out.push(row);
      continue;
    }
    const amount = convert(row.amount, row.currency, main, rates);
    if (amount === null) {
      excluded += 1;
      continue;
    }
    converted += 1;
    out.push({ ...row, amount, currency: main });
  }
  return { rows: out, note: { currency: main, converted, ratesDate: converted > 0 ? (rates?.date ?? null) : null, excluded } };
}

/** The ECB's daily file: `<Cube time="2026-11-27">` then `<Cube currency="USD" rate="1.0843"/>` lines. */
export function parseEcbRates(xml: string): FxRates | null {
  const date = /<Cube\s+time=["'](\d{4}-\d{2}-\d{2})["']/.exec(xml)?.[1];
  if (!date) return null;
  const perEuro: Record<string, number> = { EUR: 1 };
  for (const m of xml.matchAll(/<Cube\s+currency=["']([A-Z]{3})["']\s+rate=["']([\d.]+)["']/g)) {
    const rate = Number(m[2]);
    if (Number.isFinite(rate) && rate > 0) perEuro[m[1]] = rate;
  }
  return Object.keys(perEuro).length > 1 ? { date, perEuro } : null;
}
