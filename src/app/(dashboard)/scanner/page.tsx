import type { Metadata } from "next";
import { ScannerView } from "@/components/scanner/scanner-view";

export const metadata: Metadata = { title: "Email scanner" };

export default async function ScannerPage({ searchParams }: PageProps<"/scanner">) {
  const { error } = await searchParams;
  return <ScannerView error={typeof error === "string" ? error : undefined} />;
}
