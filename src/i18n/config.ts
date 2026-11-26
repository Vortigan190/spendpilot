// Languages the app is available in. Italian first: SpendPilot is built for
// Italian SMEs, with English for everyone else. The choice lives in a cookie,
// not in the URL, so every existing route keeps working.

export const LOCALES = ["it", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "it";
export const LOCALE_COOKIE = "sp_locale";

/** What each language is called, in its own language. */
export const LOCALE_LABEL: Record<Locale, string> = {
  it: "Italiano",
  en: "English",
};

/** Number and date conventions per language. */
export const INTL_LOCALE: Record<Locale, string> = {
  it: "it-IT",
  en: "en-GB",
};

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (LOCALES as readonly string[]).includes(value);

/** The best language for an Accept-Language header, for a first visit. */
export function localeFromHeader(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  for (const part of header.split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase().split("-")[0];
    if (isLocale(tag)) return tag;
  }
  return DEFAULT_LOCALE;
}
