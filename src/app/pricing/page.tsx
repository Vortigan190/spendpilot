import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Comparison } from "@/components/marketing/comparison";
import { PlansTable } from "@/components/marketing/plans-table";
import { Closing, Faq } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { label, wrap } from "@/components/marketing/styles";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing");
  return { title: t("pricing"), description: t("pricingMetaDescription") };
}

export default async function PricingPage() {
  const [t, tp] = await Promise.all([getTranslations("marketing"), getTranslations("prospetto")]);
  return (
    <div className="force-light flex flex-1 flex-col overflow-x-clip bg-card text-foreground">
      <SiteHeader />
      <main className="flex-1">
        <section className="dots border-b-[1.5px] border-rule bg-paper">
          <div className={`${wrap} flex flex-col gap-5 py-14 md:py-20`}>
            <p className={label}>{tp("plansLabel")}</p>
            <h1 className="max-w-[50rem] text-[clamp(2.5rem,5vw,4.125rem)]">{tp("plansTitle")}</h1>
            <p className="max-w-[40rem] text-lg leading-[1.6] text-body">{t("pricingPageIntro")}</p>
            <p className="max-w-[40rem] text-[0.9375rem] leading-[1.6] text-body">{tp("plansNote")}</p>
          </div>
        </section>
        <section className="bg-card">
          <div className={`${wrap} pt-14 md:pt-16`}>
            <PlansTable />
          </div>
        </section>
        <Comparison />
        <Faq />
        <Closing />
      </main>
      <SiteFooter />
    </div>
  );
}
