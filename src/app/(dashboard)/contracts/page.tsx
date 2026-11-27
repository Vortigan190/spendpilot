import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContractsPage } from "@/components/contracts/contracts-page";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("contracts"))("title") };
}

export default function ContractsRoute() {
  return <ContractsPage />;
}
