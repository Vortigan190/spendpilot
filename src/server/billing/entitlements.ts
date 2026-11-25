import { TRPCError } from "@trpc/server";
import { hasFeature, upgradeMessage, type Feature } from "@/lib/plans";
import type { Plan } from "@/types";

/** Server-side plan gate. The UI hides what it can, but this is the real check. */
export function assertFeature(plan: Plan, feature: Feature) {
  if (!hasFeature(plan, feature)) {
    throw new TRPCError({ code: "FORBIDDEN", message: `${upgradeMessage(feature)} Upgrade in Settings → Billing.` });
  }
}
