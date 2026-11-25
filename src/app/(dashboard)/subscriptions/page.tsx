import type { Metadata } from "next";
import { SubscriptionsView } from "@/components/subscriptions/subscriptions-view";
import { SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "@/types";

export const metadata: Metadata = { title: "Subscriptions" };

export default async function SubscriptionsPage({ searchParams }: PageProps<"/subscriptions">) {
  const { status } = await searchParams;
  const initialStatus = SUBSCRIPTION_STATUSES.includes(status as SubscriptionStatus)
    ? (status as SubscriptionStatus)
    : undefined;
  return <SubscriptionsView initialStatus={initialStatus} />;
}
