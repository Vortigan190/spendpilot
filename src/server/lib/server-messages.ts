import "server-only";
import type { Locale } from "@/i18n/config";
import { translatorFor } from "@/i18n/messages";
import { currentLocale } from "@/i18n/server";
import { requiredPlan, type Feature } from "@/lib/plans";

/** An error or notice in the given language. Sync, for checks that must not be skipped. */
export function msgIn(locale: Locale, key: string, params?: Record<string, string | number>): string {
  return translatorFor(locale, "serverErrors")(key, params);
}

/** An error or notice for the person who made this request, in their language. */
export async function serverMsg(key: string, params?: Record<string, string | number>): Promise<string> {
  return msgIn(await currentLocale(), key, params);
}

/** "Invoice storage is on the Pro plan.", in the given language. */
export function upgradeMsgIn(locale: Locale, feature: Feature): string {
  const plan = requiredPlan(feature);
  const plans =
    plan === "STARTER"
      ? msgIn(locale, "onStarterPro")
      : msgIn(locale, "onPlan", { plan: plan.charAt(0) + plan.slice(1).toLowerCase() });
  return msgIn(locale, `up_${feature}`, { plans });
}

export async function upgradeMsg(feature: Feature): Promise<string> {
  return upgradeMsgIn(await currentLocale(), feature);
}
