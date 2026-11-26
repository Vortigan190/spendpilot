import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ScannerView } from "@/components/scanner/scanner-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("scanner"))("title") };
}

export default async function ScannerPage({ searchParams }: PageProps<"/scanner">) {
  const { error } = await searchParams;
  return <ScannerView error={typeof error === "string" ? error : undefined} />;
}
