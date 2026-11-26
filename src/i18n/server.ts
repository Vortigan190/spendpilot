import "server-only";
import { getLocale } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { formatFor, type Format } from "./format";

export { formatFor, type Format };

/** Formatting bound to the language of the current request. */
export async function getFormat(): Promise<Format> {
  return formatFor(await currentLocale());
}

/** The request's language, or the default outside a request (scripts, tests). */
export async function currentLocale(): Promise<Locale> {
  try {
    const locale = await getLocale();
    return isLocale(locale) ? locale : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}
