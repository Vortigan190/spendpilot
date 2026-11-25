import type { Metadata } from "next";
import { BillingView } from "@/components/billing/billing-view";
import type { Plan } from "@/types";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage({ searchParams }: PageProps<"/settings/billing">) {
  const { checkout, plan } = await searchParams;
  const highlight = typeof plan === "string" ? (plan.toUpperCase() as Plan) : undefined;
  return (
    <BillingView
      checkout={checkout === "success" || checkout === "cancelled" ? checkout : undefined}
      highlight={highlight === "STARTER" || highlight === "PRO" ? highlight : undefined}
    />
  );
}
