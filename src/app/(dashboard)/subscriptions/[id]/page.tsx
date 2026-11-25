import type { Metadata } from "next";
import { SubscriptionDetail } from "@/components/subscriptions/subscription-detail";

export const metadata: Metadata = { title: "Subscription" };

export default async function SubscriptionPage({ params }: PageProps<"/subscriptions/[id]">) {
  const { id } = await params;
  return <SubscriptionDetail id={id} />;
}
