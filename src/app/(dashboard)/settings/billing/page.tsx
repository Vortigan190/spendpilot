import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BillingView } from "@/components/billing/billing-view";
import type { Plan } from "@/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing"))("title") };
}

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
