import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SubscriptionDetail } from "@/components/subscriptions/subscription-detail";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("subs"))("one") };
}

export default async function SubscriptionPage({ params }: PageProps<"/subscriptions/[id]">) {
  const { id } = await params;
  return <SubscriptionDetail id={id} />;
}
