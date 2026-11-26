import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DepartmentsView } from "@/components/settings/departments-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("departments"))("title") };
}

export default function DepartmentsPage() {
  return <DepartmentsView />;
}
