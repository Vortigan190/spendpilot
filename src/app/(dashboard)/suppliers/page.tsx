import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SuppliersView } from "@/components/suppliers/suppliers-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("suppliers"))("title") };
}

export default function SuppliersPage() {
  return <SuppliersView />;
}
