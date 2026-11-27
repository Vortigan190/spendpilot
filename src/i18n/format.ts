// Money, dates and relative days, in the conventions of the chosen language:
// "€ 1.234,56" and "26/11/2026" in Italian, "€1,234.56" and "26 Nov 2026" in
// English. Pure, so the rules are unit-tested; the hook in use-format.ts hands
// these the active language.
import { INTL_LOCALE, type Locale } from "./config";

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

function numberFormat(locale: Locale, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `n|${locale}|${JSON.stringify(options)}`;
  let fmt = cache.get(key) as Intl.NumberFormat | undefined;
  if (!fmt) {
    fmt = new Intl.NumberFormat(INTL_LOCALE[locale], options);
    cache.set(key, fmt);
  }
  return fmt;
}

function dateFormat(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `d|${locale}|${JSON.stringify(options)}`;
  let fmt = cache.get(key) as Intl.DateTimeFormat | undefined;
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(INTL_LOCALE[locale], options);
    cache.set(key, fmt);
  }
  return fmt;
}

export interface MoneyOptions {
  /** "€ 1,2 Mln" instead of the full number, for chart axes and tiles. */
  compact?: boolean;
  /** Keep the cents: prices and invoices, not totals. */
  cents?: boolean;
}

export function money(locale: Locale, amount: number, currency = "EUR", opts: MoneyOptions = {}): string {
  return numberFormat(locale, {
    style: "currency",
    currency,
    notation: opts.compact ? "compact" : "standard",
    minimumFractionDigits: opts.cents ? 2 : 0,
    maximumFractionDigits: opts.compact ? 1 : opts.cents ? 2 : 0,
  }).format(amount);
}

export function percent(locale: Locale, fraction: number, signed = true): string {
  const pct = Math.round(fraction * 100);
  const text = numberFormat(locale, { maximumFractionDigits: 0 }).format(pct);
  return `${signed && pct > 0 ? "+" : ""}${text}%`;
}

export function decimal(locale: Locale, value: number, digits = 0): string {
  return numberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

const asDate = (date: Date | string): Date => (typeof date === "string" ? new Date(date) : date);

/** Day and month, with the year only when it isn't the current one (or always, with `withYear`). */
export function day(locale: Locale, date: Date | string | null | undefined, withYear = false): string {
  if (!date) return "—";
  const d = asDate(date);
  if (Number.isNaN(d.getTime())) return "—";
  const showYear = withYear || d.getFullYear() !== new Date().getFullYear();
  return dateFormat(locale, { day: "numeric", month: "short", ...(showYear && { year: "numeric" }) }).format(d);
}

/** The full date, for documents and invoices: 26/11/2026. */
export function dayNumeric(locale: Locale, date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = asDate(date);
  return Number.isNaN(d.getTime()) ? "—" : dateFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

/** The time of day, in the reader's time zone: 09:05, 14:05. */
export function time(locale: Locale, date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = asDate(date);
  return Number.isNaN(d.getTime()) ? "—" : dateFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(d);
}

export function month(locale: Locale, date: Date | string): string {
  return dateFormat(locale, { month: "short" }).format(asDate(date));
}

const RELATIVE: Record<Locale, { today: string; tomorrow: string; yesterday: string; in: (n: string) => string; ago: (n: string) => string; days: (n: number) => string }> = {
  it: {
    today: "oggi",
    tomorrow: "domani",
    yesterday: "ieri",
    in: (n) => `tra ${n}`,
    ago: (n) => `${n} fa`,
    days: (n) => (n === 1 ? "1 giorno" : `${n} giorni`),
  },
  en: {
    today: "today",
    tomorrow: "tomorrow",
    yesterday: "yesterday",
    in: (n) => `in ${n}`,
    ago: (n) => `${n} ago`,
    days: (n) => (n === 1 ? "1 day" : `${n} days`),
  },
};

/** "today", "in 5 days", "3 days ago" — and the Italian equivalents. */
export function relativeDays(locale: Locale, date: Date | string | null | undefined, now = new Date()): string {
  if (!date) return "—";
  const d = asDate(date);
  if (Number.isNaN(d.getTime())) return "—";
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(d) - start(now)) / 86_400_000);
  const words = RELATIVE[locale];
  if (diff === 0) return words.today;
  if (diff === 1) return words.tomorrow;
  if (diff === -1) return words.yesterday;
  return diff > 0 ? words.in(words.days(diff)) : words.ago(words.days(-diff));
}

/** Every formatter bound to one language: server components, emails, PDFs. */
export function formatFor(locale: Locale) {
  return {
    locale,
    money: (amount: number, currency = "EUR", opts?: MoneyOptions) => money(locale, amount, currency, opts),
    percent: (fraction: number, signed = true) => percent(locale, fraction, signed),
    decimal: (value: number, digits = 0) => decimal(locale, value, digits),
    day: (date: Date | string | null | undefined, withYear = false) => day(locale, date, withYear),
    dayNumeric: (date: Date | string | null | undefined) => dayNumeric(locale, date),
    time: (date: Date | string | null | undefined) => time(locale, date),
    month: (date: Date | string) => month(locale, date),
    relativeDays: (date: Date | string | null | undefined, now?: Date) => relativeDays(locale, date, now),
  };
}

export type Format = ReturnType<typeof formatFor>;
