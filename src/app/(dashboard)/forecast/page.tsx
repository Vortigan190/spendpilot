import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForecastView } from "@/components/forecast/forecast-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("forecast"))("title") };
}

export default function ForecastPage() {
  return <ForecastView />;
}
