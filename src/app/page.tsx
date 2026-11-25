import { Comparison, Faq, FinalCta } from "@/components/marketing/comparison-faq";
import { Hero } from "@/components/marketing/hero";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Features, HowItWorks, Problem, SectionHeading } from "@/components/marketing/sections";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Problem />
        <HowItWorks />
        <Features />
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 md:px-8">
          <div className="flex justify-center text-center [&>div]:mx-auto">
            <SectionHeading
              eyebrow="Pricing"
              title="Simple pricing. No per-seat fees."
              intro="One flat price for your whole team."
            />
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
