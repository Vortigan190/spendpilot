import type { Metadata } from "next";
import { Comparison, Faq } from "@/components/marketing/comparison-faq";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = {
  title: "Pricing",
  description: "SpendPilot is $9 a month for one person, $19 or $29 for the whole team (not per seat), and Ultra for companies over 150 people.",
};

export default function PricingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-24 md:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="num text-xs tracking-[0.16em] text-primary uppercase">Pricing</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
              Simple pricing. No per-seat fees.
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">
              One flat price for your whole team. Ramp costs $15 a user; SpendPilot costs $19 a team.
            </p>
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
