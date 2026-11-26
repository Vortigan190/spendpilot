import "server-only";
import { getLocale } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { day, dayNumeric, decimal, money, month, percent, relativeDays, type MoneyOptions } from "./format";

/** The same formatting as useFormat(), for server components, emails and PDFs. */
export function formatFor(locale: Locale) {
  return {
    locale,
    money: (amount: number, currency = "EUR", opts?: MoneyOptions) => money(locale, amount, currency, opts),
    percent: (fraction: number, signed = true) => percent(locale, fraction, signed),
    decimal: (value: number, digits = 0) => decimal(locale, value, digits),
    day: (date: Date | string | null | undefined, withYear = false) => day(locale, date, withYear),
    dayNumeric: (date: Date | string | null | undefined) => dayNumeric(locale, date),
    month: (date: Date | string) => month(locale, date),
    relativeDays: (date: Date | string | null | undefined, now?: Date) => relativeDays(locale, date, now),
  };
}

export type Format = ReturnType<typeof formatFor>;

/** Formatting bound to the language of the current request. */
export async function getFormat(): Promise<Format> {
  const locale = await getLocale();
  return formatFor(isLocale(locale) ? locale : DEFAULT_LOCALE);
}
