import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { demoMode } from "@/server/lib/env";
import { Receipt } from "./receipt";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[36rem] bg-[radial-gradient(50%_60%_at_75%_30%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent)]"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 md:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20 lg:pb-28">
        <div>
          <p className="num text-xs tracking-[0.16em] text-primary uppercase">For teams of 5-50</p>
          <h1 className="mt-4 text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-6xl lg:text-[4.4rem]">
            See how much you <em className="font-semibold text-primary not-italic">really</em> spend on SaaS
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">
            SpendPilot scans your email, finds every subscription, and shows you the number you&apos;ve been
            avoiding. No corporate card required.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/sign-up" className={buttonVariants({ size: "lg", className: "h-11 px-5 text-base" })}>
              Get started <ArrowRight />
            </Link>
            <Link
              href="/sign-in"
              className={buttonVariants({
                variant: "outline",
                size: "lg",
                className: "h-11 border-foreground/15 px-5 text-base dark:border-foreground/20",
              })}
            >
              {demoMode() ? "Open the live demo" : "Sign in"}
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">From $9 a month for one person, $19 for the whole team. Cancel any time.</p>
        </div>
        <Receipt />
      </div>
    </section>
  );
}
