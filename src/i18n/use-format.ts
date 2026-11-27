"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";
import { DEFAULT_LOCALE, isLocale } from "./config";
import { day, dayNumeric, decimal, money, month, percent, relativeDays, time, type MoneyOptions } from "./format";

/**
 * Money and dates in the language the person chose. One hook instead of a
 * locale argument at every call site:
 *
 *   const f = useFormat();
 *   f.money(12.5, "EUR", { cents: true })  →  "€ 12,50"
 */
export function useFormat() {
  const raw = useLocale();
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  return useMemo(
    () => ({
      locale,
      money: (amount: number, currency = "EUR", opts?: MoneyOptions) => money(locale, amount, currency, opts),
      percent: (fraction: number, signed = true) => percent(locale, fraction, signed),
      decimal: (value: number, digits = 0) => decimal(locale, value, digits),
      day: (date: Date | string | null | undefined, withYear = false) => day(locale, date, withYear),
      dayNumeric: (date: Date | string | null | undefined) => dayNumeric(locale, date),
      time: (date: Date | string | null | undefined) => time(locale, date),
      month: (date: Date | string) => month(locale, date),
      relativeDays: (date: Date | string | null | undefined, now?: Date) => relativeDays(locale, date, now),
    }),
    [locale],
  );
}
