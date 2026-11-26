import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SubscriptionsView } from "@/components/subscriptions/subscriptions-view";
import { SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "@/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("subs"))("title") };
}

export default async function SubscriptionsPage({ searchParams }: PageProps<"/subscriptions">) {
  const { status } = await searchParams;
  const initialStatus = SUBSCRIPTION_STATUSES.includes(status as SubscriptionStatus)
    ? (status as SubscriptionStatus)
    : undefined;
  return <SubscriptionsView initialStatus={initialStatus} />;
}
