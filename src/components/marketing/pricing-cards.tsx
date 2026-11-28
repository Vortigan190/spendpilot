"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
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

/** Prices are in euro: SpendPilot is sold to Italian and European teams. */
const CURRENCY = "EUR";

const card = "pop relative flex h-full flex-col gap-5 rounded-[1.75rem] p-7 text-ink shadow-[8px_8px_0_#14091f] [--line:#14091f] [--pop:#14091f]";
const cta =
  "press mt-auto inline-flex min-h-[3.375rem] w-full items-center justify-center rounded-full px-5 text-center text-[1.0625rem] font-semibold outline-none [--line:#14091f] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink";

/** One card per plan: white, the featured one on the hero's colours, Ultra in ink. */
export function PricingCards({ renderCta }: PricingCardsProps) {
  const t = useTranslations("plans");
  const f = useFormat();
  const [annual, setAnnual] = useState(false);
  const interval: Interval = annual ? "year" : "month";
  const ultraHref = ultraContactHref();

  return (
    <div className="text-ink">
      <div role="group" aria-label={t("billingPeriod")} className="inline-flex flex-wrap gap-1 rounded-full border-[3px] border-ink bg-white p-1.5 text-[0.9375rem] font-semibold">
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
              "rounded-full px-4 py-2 transition-colors outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
              annual === o.value ? "bg-ink text-white" : "hover:bg-butter",
            )}
          >
            {o.label}
            {o.note && <span className={cn("num ml-2 text-xs", annual === o.value ? "text-sun" : "text-[#c73a06]")}>{o.note}</span>}
          </button>
        ))}
      </div>

      <ul className="mt-10 grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const perMonth = annual ? p.annual / 12 : p.monthly;
          return (
            <li key={p.key} className={cn(card, p.featured ? "bg-hero" : "bg-white")}>
              {p.featured && (
                <span className="absolute -top-5 right-5 rotate-6 rounded-full border-[3px] border-ink bg-sun px-4 py-2 text-sm leading-tight font-semibold">
                  {t("mostTeams")}
                </span>
              )}
              <div>
                <h3 className="display text-[2.5rem]">{p.name}</h3>
                <p className={cn("mt-2 text-[0.9375rem]", p.featured ? "font-medium" : "text-[#4a4350]")}>{t(p.blurb)}</p>
              </div>
              <div>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="num text-[3.25rem] leading-none font-semibold">{f.money(perMonth, CURRENCY, { cents: perMonth % 1 !== 0 })}</span>
                  <span className="text-[1.0625rem]">{t("perMonth")}</span>
                </p>
                <p className={cn("num mt-2 min-h-5 text-xs", !p.featured && "text-[#4a4350]")}>
                  {annual ? t("billedYearly", { amount: f.money(p.annual, CURRENCY) }) : p.key === "SOLO" ? t("forOnePerson") : t("flatNotPerSeat")}
                </p>
              </div>
              <Features limits={p.limits} features={p.features} />
              {renderCta ? (
                <div className="mt-auto">{renderCta(p, interval)}</div>
              ) : (
                <Link href="/sign-up" className={cn(cta, p.featured ? "bg-ink text-white [--pop:#fff]" : "bg-white [--pop:#14091f]")}>
                  {t(p.cta)}
                </Link>
              )}
            </li>
          );
        })}

        <li className={cn(card, "bg-ink text-white")}>
          <div>
            <h3 className="display text-[2.5rem]">{ULTRA.name}</h3>
            <p className="mt-2 text-[0.9375rem] text-ink-muted">{t(ULTRA.blurb)}</p>
          </div>
          <div>
            <p className="num text-[2.5rem] leading-[1.3] font-semibold text-sun">{t("custom")}</p>
            <p className="num mt-2 min-h-5 text-xs text-ink-muted">{t("annualContract")}</p>
          </div>
          <Features limits={[...ULTRA.limits]} features={[...ULTRA.features]} tone="ink" />
          {ultraHref ? (
            <a href={ultraHref} className={cn(cta, "bg-sun text-ink [--pop:#ff3d8b]")}>
              {t(ULTRA.cta)}
            </a>
          ) : (
            <p className="mt-auto flex min-h-[3.375rem] items-center justify-center rounded-full border-[3px] border-dashed border-white/40 px-5 text-center text-[0.9375rem] text-ink-muted">
              {t("contactSoon")}
            </p>
          )}
        </li>
      </ul>
    </div>
  );
}

function Features({ limits, features, tone = "paper" }: { limits: string[]; features: string[]; tone?: "paper" | "ink" }) {
  const t = useTranslations("plans");
  return (
    <ul className="space-y-2 text-[0.9375rem] leading-snug">
      {[...limits, ...features].map((key, i) => (
        <li key={key} className={cn("flex gap-2.5", i < limits.length && "font-semibold")}>
          <Check className={cn("mt-0.5 size-4 shrink-0", tone === "ink" && "text-sun")} strokeWidth={3} aria-hidden />
          {t(key)}
        </li>
      ))}
    </ul>
  );
}
