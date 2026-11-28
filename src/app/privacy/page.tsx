import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/marketing/legal-page";
import { companyReady } from "@/lib/company";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  // A draft stays out of search engines.
  return { title: t("privacy"), description: t("privacyDescription"), robots: companyReady() ? undefined : { index: false, follow: false } };
}

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
