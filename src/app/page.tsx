import { Hero } from "@/components/marketing/hero";
import { PlansTable } from "@/components/marketing/plans-table";
import { Closing, CutSection, EstimateSection, Faq, Figures, Governance, Modules, SectionHeading } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { wrap } from "@/components/marketing/styles";
import { getTranslations } from "next-intl/server";

export default async function Home() {
  const t = await getTranslations("prospetto");
  return (
    // Always the light look: the page is built on its own colours, not on the theme.
    <div className="force-light flex flex-1 flex-col overflow-x-clip bg-card text-foreground">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Figures />
        <CutSection />
        <Modules />
        <Governance />
        <EstimateSection />
        <section id="piani" className="scroll-mt-6 bg-card">
          <div className={`${wrap} flex flex-col gap-9 pt-20 md:pt-24`}>
            <SectionHeading eyebrow={t("plansLabel")} title={t("plansTitle")} intro={t("plansNote")} />
            <PlansTable />
          </div>
        </section>
        <Faq />
        <Closing />
      </main>
      <SiteFooter />
    </div>
  );
}
