import { Comparison, Faq, FinalCta } from "@/components/marketing/comparison-faq";
import { Hero } from "@/components/marketing/hero";
import { Pillars } from "@/components/marketing/pillars";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { HowItWorks, Problem, SectionHeading, Security, TrustStrip } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { getTranslations } from "next-intl/server";

export default async function Home() {
  const t = await getTranslations("marketing");
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <TrustStrip />
        <Problem />
        <HowItWorks />
        <Pillars />
        <Security />
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 md:px-8 md:py-24">
          <div className="flex justify-center text-center [&>div]:mx-auto">
            <SectionHeading eyebrow={t("pricing")} title={t("pricingTitle")} intro={t("pricingIntro")} />
          </div>
          <div className="mt-10">
            <PricingCards />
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
