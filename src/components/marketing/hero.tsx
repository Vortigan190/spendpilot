import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { demoMode } from "@/server/lib/env";
import { Receipt } from "./receipt";

export async function Hero() {
  const t = await getTranslations("marketing");
  return (
    <section className="relative overflow-hidden">
      {/* Security-paper hatching, fading out towards the text. */}
      <div aria-hidden className="guilloche-field pointer-events-none absolute inset-0 text-primary/[0.08]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(100deg,var(--background)_32%,transparent_78%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 md:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20 lg:pb-28">
        <div>
          <p className="eyebrow text-primary">{t("heroEyebrow")}</p>
          <h1 className="mt-5 text-[2.75rem] leading-[1.02] font-medium tracking-[-0.025em] text-balance sm:text-6xl lg:text-[4.5rem]">
            {t.rich("heroTitle", { em: (c) => <em className="text-primary">{c}</em> })}
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">{t("heroBody")}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/sign-up" className={buttonVariants({ size: "lg", className: "h-11 px-5 text-base" })}>
              {t("getStarted")} <ArrowRight />
            </Link>
            <Link href="/sign-in" className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 px-5 text-base" })}>
              {demoMode() ? t("openDemo") : t("signIn")}
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{t("heroPrice")}</p>
        </div>
        <div className="relative">
          <div aria-hidden className="guilloche-rosette pointer-events-none absolute top-1/2 left-1/2 size-[34rem] -translate-x-1/2 -translate-y-1/2 text-primary/20" />
          <Receipt />
        </div>
      </div>
    </section>
  );
}
