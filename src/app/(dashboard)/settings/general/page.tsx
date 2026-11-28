import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GeneralView } from "@/components/settings/general-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("general"))("title") };
}

export default function GeneralSettingsPage() {
  return <GeneralView />;
}
