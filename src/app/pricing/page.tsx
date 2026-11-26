import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Comparison, Faq } from "@/components/marketing/comparison-faq";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing");
  return { title: t("pricing"), description: t("pricingMetaDescription") };
}

export default async function PricingPage() {
  const t = await getTranslations("marketing");
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-24 md:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="num text-xs tracking-[0.16em] text-primary uppercase">{t("pricing")}</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl">{t("pricingTitle")}</h1>
            <p className="mt-4 text-lg text-muted-foreground">{t("pricingPageIntro")}</p>
          </div>
          <div className="mt-12">
            <PricingCards />
          </div>
        </section>
        <Comparison />
        <Faq />
      </main>
      <SiteFooter />
    </div>
  );
}
