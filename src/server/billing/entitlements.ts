import { TRPCError } from "@trpc/server";
import type { Locale } from "@/i18n/config";
import { hasFeature, type Feature } from "@/lib/plans";
import { msgIn, upgradeMsgIn } from "@/server/lib/server-messages";
import type { Plan } from "@/types";

/**
 * Server-side plan gate. The UI hides what it can, but this is the real check.
 * Sync on purpose: a forgotten `await` can't turn the check into a no-op.
 */
export function assertFeature(plan: Plan, feature: Feature, locale: Locale) {
  if (!hasFeature(plan, feature)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: msgIn(locale, "upgradeInBilling", { message: upgradeMsgIn(locale, feature) }),
    });
  }
}
