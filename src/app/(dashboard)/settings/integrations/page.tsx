import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { IntegrationsView } from "@/components/settings/integrations-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("integrations"))("title") };
}

export default function IntegrationsPage() {
  // useSearchParams (the "Add to Slack" return) needs a Suspense boundary.
  return (
    <Suspense>
      <IntegrationsView />
    </Suspense>
  );
}
