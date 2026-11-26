import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import en from "../../messages/en.json";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, localeFromHeader, type Locale } from "./config";

/** The language for this request: the cookie first, then the browser's own. */
export async function localeFor(): Promise<Locale> {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return localeFromHeader((await headers()).get("accept-language"));
}

type Messages = Record<string, unknown>;

/** English underneath, the chosen language on top: a missing line never shows a key. */
function withFallback(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const current = out[key];
    out[key] =
      value && typeof value === "object" && current && typeof current === "object"
        ? withFallback(current as Messages, value as Messages)
        : value;
  }
  return out;
}

export default getRequestConfig(async () => {
  const locale = await localeFor();
  const messages =
    locale === "en" ? (en as Messages) : withFallback(en as Messages, (await import(`../../messages/${locale}.json`)).default);
  return { locale, messages, timeZone: "Europe/Rome" };
});

export { DEFAULT_LOCALE };
