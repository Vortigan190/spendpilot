// Alert text is stored as a message key plus raw values, and written out in
// the reader's language when shown (alert center, daily email). Amounts and
// dates stay raw so each language formats them its own way. The English
// title/message columns are kept as the fallback for older rows.
import type { Locale } from "@/i18n/config";
import { formatFor } from "@/i18n/format";
import { translatorFor } from "@/i18n/messages";

export type CopyValue =
  | string
  | number
  | { money: number; currency: string; cents?: boolean }
  | { date: string }
  | { list: string[]; more: number }
  | { group: string };

export interface AlertCopy {
  /** `alertCopy.<key>_title` and `alertCopy.<key>_body` in the messages. */
  key: string;
  params: Record<string, CopyValue>;
}

export const money = (amount: number, currency: string, cents = true): CopyValue => ({ money: amount, currency, cents });
export const date = (d: Date): CopyValue => ({ date: d.toISOString() });
/** The first few names; the rest become "and 3 more". */
export const list = (names: string[], max = 4): CopyValue => ({ list: names.slice(0, max), more: Math.max(0, names.length - max) });
/** A duplicate-detector group ("chat", "pm"…), named in the reader's language. */
export const group = (key: string): CopyValue => ({ group: key });

function isCopy(value: unknown): value is AlertCopy["params"] {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** One raw value as text in the given language. */
export function renderValue(locale: Locale, value: CopyValue): string | number {
  if (typeof value !== "object") return value;
  const f = formatFor(locale);
  if ("money" in value) return f.money(value.money, value.currency, { cents: value.cents });
  if ("date" in value) return f.day(value.date);
  if ("group" in value) return translatorFor(locale, "dupGroups")(value.group);
  const joined = new Intl.ListFormat(locale, { type: "conjunction" }).format(value.list);
  return value.more > 0
    ? translatorFor(locale, "alertCopy")("andMore", { list: value.list.join(", "), count: value.more })
    : joined;
}

export function renderParams(locale: Locale, params: AlertCopy["params"]): Record<string, string | number> {
  return Object.fromEntries(Object.entries(params).map(([k, v]) => [k, renderValue(locale, v)]));
}

/** The alert's title and message in the reader's language (English text for older rows). */
export function alertText(
  locale: Locale,
  row: { title: string; message: string; copyKey: string | null; copyParams: unknown },
): { title: string; message: string } {
  if (!row.copyKey || !isCopy(row.copyParams)) return { title: row.title, message: row.message };
  const t = translatorFor(locale, "alertCopy");
  if (!t.has(`${row.copyKey}_title`) || !t.has(`${row.copyKey}_body`)) return { title: row.title, message: row.message };
  const params = renderParams(locale, row.copyParams as AlertCopy["params"]);
  try {
    return { title: t(`${row.copyKey}_title`, params), message: t(`${row.copyKey}_body`, params) };
  } catch {
    return { title: row.title, message: row.message };
  }
}
