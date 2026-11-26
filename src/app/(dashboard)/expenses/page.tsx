import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ExpensesView } from "@/components/expenses/expenses-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("expenses"))("title") };
}

export default function ExpensesPage() {
  return <ExpensesView />;
}
