import { Hero, Marquee } from "@/components/marketing/hero";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Alerts, BeforeAfter, CalcSection, Counter, CutSection, Faq, Features, FinalCta, ThreeMoves } from "@/components/marketing/sections";
import { SiteFooter } from "@/components/marketing/site-header";
import { wrap } from "@/components/marketing/styles";
import { getTranslations } from "next-intl/server";

export default async function Home() {
  const t = await getTranslations("landing");
  return (
    // Always the light look: the page is built on its own colours, not on the theme.
    <div className="force-light flex flex-1 flex-col overflow-x-clip bg-paper text-ink">
      <main className="flex-1">
        <Hero />
        <Marquee />
        <Counter />
        <CutSection />
        <BeforeAfter />
        <ThreeMoves />
        <Features />
        <Alerts />
        <CalcSection />
        <section id="pricing" className="dots scroll-mt-4">
          <div className={`${wrap} flex flex-col gap-10 py-20 md:py-28`}>
            <div>
              <h2 className="display text-[clamp(3rem,8vw,8rem)]">{t("pricingTitle")}</h2>
              <p className="mt-5 max-w-2xl text-xl leading-normal font-medium">{t("pricingIntro")}</p>
            </div>
            <PricingCards />
          </div>
        </section>
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}
