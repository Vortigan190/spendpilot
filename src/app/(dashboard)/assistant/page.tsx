import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AssistantView } from "@/components/assistant/assistant-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("assistant"))("title") };
}

export default async function AssistantPage({ searchParams }: PageProps<"/assistant">) {
  const { q } = await searchParams;
  return <AssistantView seed={typeof q === "string" ? q.slice(0, 2000) : undefined} />;
}
