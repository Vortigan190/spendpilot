import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Comparison } from "@/components/marketing/comparison";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Faq, FinalCta } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { chip, wrap } from "@/components/marketing/styles";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing");
  return { title: t("pricing"), description: t("pricingMetaDescription") };
}

export default async function PricingPage() {
  const [t, tl] = await Promise.all([getTranslations("marketing"), getTranslations("landing")]);
  return (
    <div className="force-light flex flex-1 flex-col overflow-x-clip bg-paper text-ink">
      <SiteHeader />
      <main className="flex-1">
        <section className="dots">
          <div className={`${wrap} flex flex-col gap-10 pt-14 pb-20 md:pt-20 md:pb-28`}>
            <div>
              <p>
                <span className={cn(chip, "bg-sun")}>{t("pricing")}</span>
              </p>
              <h1 className="mt-6 max-w-[70rem] text-[clamp(3rem,8vw,8rem)] leading-[0.88]">{tl("pricingTitle")}</h1>
              <p className="mt-6 max-w-2xl text-xl leading-normal font-medium text-pretty">{t("pricingPageIntro")}</p>
            </div>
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
