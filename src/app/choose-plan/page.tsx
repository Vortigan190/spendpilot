import { redirect } from "next/navigation";
import { ChoosePlan } from "@/components/billing/choose-plan";
import { needsPlan } from "@/lib/plans";
import { canManageBilling } from "@/server/auth/permissions";
import { requireMember } from "@/server/auth/session";
import { confirmCheckout, stripeConfigured } from "@/server/billing/stripe";
import { db } from "@/server/lib/db";
import { demoMode } from "@/server/lib/env";

// Every workspace pays before using SpendPilot (no free plan). New workspaces
// and ones whose subscription ended land here from the app and onboarding.
export default async function ChoosePlanPage({ searchParams }: PageProps<"/choose-plan">) {
  const member = await requireMember();
  const { session_id: sessionId, checkout } = await searchParams;
  let plan = member.organization.plan;
  let confirming = false;

  // Back from Stripe Checkout: apply the payment now rather than waiting for the webhook.
  if (needsPlan(plan) && typeof sessionId === "string" && stripeConfigured()) {
    const paid = await confirmCheckout(sessionId, member.organizationId).catch(() => false);
    if (paid) {
      const org = await db.organization.findUniqueOrThrow({ where: { id: member.organizationId }, select: { plan: true } });
      plan = org.plan;
    }
    confirming = needsPlan(plan); // e.g. a bank payment still processing
  }

  if (!needsPlan(plan)) redirect(member.organization.onboardedAt ? "/dashboard" : "/onboarding");

  const canPay = canManageBilling(member.role);
  const owner = canPay
    ? null
    : await db.member.findFirst({
        where: { organizationId: member.organizationId, role: "OWNER" },
        select: { name: true, email: true },
      });
  const demoPlans = demoMode() && !stripeConfigured();

  return (
    <ChoosePlan
      orgName={member.organization.name}
      canPay={canPay}
      ownerName={owner ? (owner.name ?? owner.email) : null}
      mode={demoPlans ? "demo" : stripeConfigured() ? "stripe" : "closed"}
      cancelled={checkout === "cancelled"}
      confirming={confirming}
      lapsed={!!member.organization.onboardedAt}
    />
  );
}
