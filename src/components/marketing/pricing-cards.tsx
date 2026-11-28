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
   * The button under each self-serve plan. Default: a link to sign up. The
   * plan picker passes its own buttons that start checkout.
   */
  renderCta?: (plan: PricingPlan, interval: Interval) => React.ReactNode;
}

/** Prices are in euro: SpendPilot is sold to Italian and European teams. */
const CURRENCY = "EUR";

const card = "panel relative flex h-full flex-col gap-5 p-6";

/** One column per plan, with a monthly / yearly switch. Used where a plan is chosen inside the app. */
export function PricingCards({ renderCta }: PricingCardsProps) {
  const t = useTranslations("plans");
  const f = useFormat();
  const [annual, setAnnual] = useState(false);
  const interval: Interval = annual ? "year" : "month";
  const ultraHref = ultraContactHref();

  return (
    <div>
      <div role="group" aria-label={t("billingPeriod")} className="inline-flex text-[0.9375rem] font-medium">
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
              "border border-input px-4 py-2 outline-none first:rounded-l-md last:rounded-r-md last:border-l-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              annual === o.value ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent",
            )}
          >
            {o.label}
            {o.note && <span className={cn("num ml-2 text-xs", annual === o.value ? "opacity-80" : "text-muted-foreground")}>{o.note}</span>}
          </button>
        ))}
      </div>

      <ul className="mt-8 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const perMonth = annual ? p.annual / 12 : p.monthly;
          return (
            <li key={p.key} className={cn(card, p.featured && "border-t-2 border-t-rule")}>
              <div>
                {p.featured && <p className="eyebrow mb-2 text-[0.6875rem] text-muted-foreground">{t("mostTeams")}</p>}
                <h3 className="display text-2xl">{p.name}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{t(p.blurb)}</p>
              </div>
              <div>
                <p className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className="num text-[2.25rem] leading-none font-medium">{f.money(perMonth, CURRENCY, { cents: perMonth % 1 !== 0 })}</span>
                  <span className="text-sm text-muted-foreground">{t("perMonth")}</span>
                </p>
                <p className="mt-2 min-h-5 text-xs text-muted-foreground">
                  {annual ? t("billedYearly", { amount: f.money(p.annual, CURRENCY) }) : p.key === "SOLO" ? t("forOnePerson") : t("flatNotPerSeat")}
                </p>
              </div>
              <Features limits={p.limits} features={p.features} />
              <div className="mt-auto">
                {renderCta ? (
                  renderCta(p, interval)
                ) : (
                  <Link href="/sign-up" className={buttonVariants({ variant: p.featured ? "default" : "outline", className: "w-full" })}>
                    {t(p.cta)}
                  </Link>
                )}
              </div>
            </li>
          );
        })}

        <li className={card}>
          <div>
            <h3 className="display text-2xl">{ULTRA.name}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{t(ULTRA.blurb)}</p>
          </div>
          <div>
            <p className="display text-[2.25rem] leading-none">{t("custom")}</p>
            <p className="mt-2 min-h-5 text-xs text-muted-foreground">{t("annualContract")}</p>
          </div>
          <Features limits={[...ULTRA.limits]} features={[...ULTRA.features]} />
          <div className="mt-auto">
            {ultraHref ? (
              <a href={ultraHref} className={buttonVariants({ variant: "outline", className: "w-full" })}>
                {t(ULTRA.cta)}
              </a>
            ) : (
              <p className="flex min-h-10 items-center justify-center border border-dashed px-4 text-center text-sm text-muted-foreground">{t("contactSoon")}</p>
            )}
          </div>
        </li>
      </ul>
    </div>
  );
}

function Features({ limits, features }: { limits: string[]; features: string[] }) {
  const t = useTranslations("plans");
  return (
    <ul className="space-y-2 border-t pt-4 text-sm leading-snug">
      {[...limits, ...features].map((key, i) => (
        <li key={key} className={cn("flex gap-2.5", i < limits.length && "font-medium")}>
          <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          {t(key)}
        </li>
      ))}
    </ul>
  );
}
