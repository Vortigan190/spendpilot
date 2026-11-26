import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InvoicesView } from "@/components/invoices/invoices-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("invoices"))("title") };
}

export default function InvoicesPage() {
  return <InvoicesView />;
}
