import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Comparison, Faq, FinalCta } from "@/components/marketing/comparison-faq";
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
        <section className="relative overflow-hidden">
          <div aria-hidden className="guilloche-field pointer-events-none absolute inset-x-0 top-0 h-80 text-primary/[0.08]" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[linear-gradient(180deg,transparent,var(--background))]" />
          <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-20 md:px-8 md:pt-20 md:pb-24">
            <div className="mx-auto max-w-2xl text-center">
              <p className="eyebrow text-primary">{t("pricing")}</p>
              <h1 className="mt-4 text-4xl leading-[1.05] font-medium tracking-[-0.02em] text-balance sm:text-6xl">{t("pricingTitle")}</h1>
              <p className="mt-5 text-lg text-pretty text-muted-foreground">{t("pricingPageIntro")}</p>
            </div>
            <div className="mt-12">
              <PricingCards />
            </div>
          </div>
        </section>
        <Comparison />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}
