"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useFormat } from "@/i18n/use-format";
import { PLANS, ULTRA, ultraContactHref, type PricingPlan } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export type Interval = "month" | "year";

interface PricingCardsProps {
  /**
   * The button under each self-serve plan. Default: a link to sign up (the
   * landing page). The plan picker passes its own buttons that start checkout.
   */
  renderCta?: (plan: PricingPlan, interval: Interval) => React.ReactNode;
}

const ctaClass = (featured?: boolean) =>
  buttonVariants({ variant: featured ? "default" : "outline", className: "mt-6 h-10 w-full" });

/** Prices are in euro: SpendPilot is sold to Italian and European teams. */
const CURRENCY = "EUR";

export function PricingCards({ renderCta }: PricingCardsProps) {
  const t = useTranslations("plans");
  const f = useFormat();
  const [annual, setAnnual] = useState(false);
  const interval: Interval = annual ? "year" : "month";
  const ultraHref = ultraContactHref();

  return (
    <div>
      <div className="flex justify-center">
        <div role="group" aria-label={t("billingPeriod")} className="inline-flex rounded-full border bg-card p-1 text-sm shadow-paper">
          {[
            { value: false, label: t("monthly") },
            { value: true, label: t("annual"), note: t("twoMonthsFree") },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={annual === o.value}
              onClick={() => setAnnual(o.value)}
              className={cn(
                "rounded-full px-4 py-1.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                annual === o.value ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
              {o.note && <span className={cn("ml-1.5 text-xs", annual === o.value ? "text-brass" : "text-primary")}>{o.note}</span>}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-10 grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const perMonth = annual ? p.annual / 12 : p.monthly;
          return (
            <li key={p.key} className={cn("panel relative flex h-full flex-col p-6", p.featured && "border-primary shadow-raised ring-1 ring-primary")}>
              {p.featured && (
                <span className="eyebrow absolute -top-2.5 left-6 rounded-[5px] bg-primary px-2 py-0.5 text-[10px] text-primary-foreground">{t("mostTeams")}</span>
              )}
              <h3 className="font-display text-2xl font-medium">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(p.blurb)}</p>
              <p className="mt-6 flex items-baseline gap-1.5">
                <span className="figure text-5xl font-medium">{f.money(perMonth, CURRENCY, { cents: perMonth % 1 !== 0 })}</span>
                <span className="text-sm text-muted-foreground">{t("perMonth")}</span>
              </p>
              <p className="mt-1.5 h-5 text-xs text-muted-foreground">
                {annual ? t("billedYearly", { amount: f.money(p.annual, CURRENCY) }) : p.key === "SOLO" ? t("forOnePerson") : t("flatNotPerSeat")}
              </p>

              {renderCta ? (
                renderCta(p, interval)
              ) : (
                <Link href="/sign-up" className={ctaClass(p.featured)}>
                  {t(p.cta)}
                </Link>
              )}

              <Features limits={p.limits} features={p.features} />
            </li>
          );
        })}

        <li className="relative flex h-full flex-col overflow-hidden rounded-xl bg-ink p-6 text-ink-foreground shadow-paper">
          <div aria-hidden className="guilloche-rosette pointer-events-none absolute -top-24 -right-24 size-72 text-brass/25" />
          <h3 className="relative font-display text-2xl font-medium">{ULTRA.name}</h3>
          <p className="relative mt-1 text-sm text-ink-muted">{t(ULTRA.blurb)}</p>
          <p className="relative mt-6 flex items-baseline gap-1">
            <span className="figure text-[2.6rem] leading-[1.15] font-medium">{t("custom")}</span>
          </p>
          <p className="relative mt-1.5 h-5 text-xs text-ink-muted">{t("annualContract")}</p>
          {ultraHref ? (
            <a
              href={ultraHref}
              className="relative mt-6 flex h-10 items-center justify-center rounded-lg bg-white text-sm font-medium text-[#0f1a2e] outline-none transition-colors hover:bg-white/90 focus-visible:ring-3 focus-visible:ring-white/50"
            >
              {t(ULTRA.cta)}
            </a>
          ) : (
            <p className="relative mt-6 flex h-10 items-center justify-center rounded-lg border border-dashed border-white/25 text-sm text-ink-muted">{t("contactSoon")}</p>
          )}
          <Features limits={[...ULTRA.limits]} features={[...ULTRA.features]} tone="ink" />
        </li>
      </ul>
    </div>
  );
}

function Features({ limits, features, tone = "paper" }: { limits: string[]; features: string[]; tone?: "paper" | "ink" }) {
  const t = useTranslations("plans");
  return (
    <ul className={cn("relative mt-6 space-y-2.5 border-t pt-6 text-sm", tone === "ink" && "border-white/10")}>
      {[...limits, ...features].map((key, i) => (
        <li key={key} className={cn("flex gap-2.5", i < limits.length && "font-medium")}>
          <Check className={cn("mt-0.5 size-4 shrink-0", tone === "ink" ? "text-brass" : "text-primary")} aria-hidden />
          {t(key)}
        </li>
      ))}
    </ul>
  );
}
