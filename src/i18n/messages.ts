// Messages for a language without a request: emails from the cron, server
// error messages. The request config (request.ts) uses the same merge.
import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import it from "../../messages/it.json";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";

type Messages = Record<string, unknown>;

/** English underneath, the chosen language on top: a missing line never shows a key. */
export function withFallback(base: Messages, over: Messages): Messages {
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

const merged: Record<Locale, Messages> = {
  en: en as Messages,
  it: withFallback(en as Messages, it as Messages),
};

export function messagesFor(locale: Locale): Messages {
  return merged[locale];
}

/** A stored language (a member's, say) or the default when there is none. */
export const localeOr = (value: string | null | undefined): Locale => (isLocale(value) ? value : DEFAULT_LOCALE);

type Translate = ((key: string, values?: Record<string, string | number | Date>) => string) & {
  /** Whether the key exists (a missing key would print its own path). */
  has: (key: string) => boolean;
};

/** `t()` for one section of the messages, in the given language. */
export function translatorFor(locale: Locale, namespace: string): Translate {
  return createTranslator({ locale, messages: messagesFor(locale), namespace, timeZone: "Europe/Rome" }) as unknown as Translate;
}
