import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, localeFromHeader, type Locale } from "./config";
import { messagesFor } from "./messages";

/** The language for this request: the cookie first, then the browser's own. */
export async function localeFor(): Promise<Locale> {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(chosen)) return chosen;
  return localeFromHeader((await headers()).get("accept-language"));
}

export default getRequestConfig(async () => {
  const locale = await localeFor();
  return { locale, messages: messagesFor(locale), timeZone: "Europe/Rome" };
});

export { DEFAULT_LOCALE };
