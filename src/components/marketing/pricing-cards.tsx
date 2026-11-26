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
        <div role="group" aria-label={t("billingPeriod")} className="inline-flex rounded-full border bg-card p-1 text-sm">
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
                annual === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
              {o.note && (
                <span className={cn("ml-1.5 text-xs", annual === o.value ? "opacity-70" : "text-primary")}>{o.note}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-10 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const perMonth = annual ? p.annual / 12 : p.monthly;
          return (
            <li
              key={p.key}
              className={cn(
                "relative flex h-full flex-col rounded-2xl border bg-card p-6",
                p.featured && "border-primary shadow-[0_12px_32px_-12px_color-mix(in_oklab,var(--primary)_45%,transparent)]",
              )}
            >
              {p.featured && (
                <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                  {t("mostTeams")}
                </span>
              )}
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(p.blurb)}</p>
              <p className="mt-6 flex items-baseline gap-1">
                <span className="num text-4xl font-semibold tracking-tight">
                  {f.money(perMonth, CURRENCY, { cents: perMonth % 1 !== 0 })}
                </span>
                <span className="text-sm text-muted-foreground">{t("perMonth")}</span>
              </p>
              <p className="num mt-1 h-5 text-xs text-muted-foreground">
                {annual
                  ? t("billedYearly", { amount: f.money(p.annual, CURRENCY) })
                  : p.key === "SOLO"
                    ? t("forOnePerson")
                    : t("flatNotPerSeat")}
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

        <li className="relative flex h-full flex-col rounded-2xl border border-dashed bg-card p-6">
          <h3 className="text-lg font-semibold">{ULTRA.name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t(ULTRA.blurb)}</p>
          <p className="mt-6 flex items-baseline gap-1">
            <span className="text-4xl font-semibold tracking-tight">{t("custom")}</span>
          </p>
          <p className="mt-1 h-5 text-xs text-muted-foreground">{t("annualContract")}</p>
          {ultraHref ? (
            <a href={ultraHref} className={ctaClass()}>
              {t(ULTRA.cta)}
            </a>
          ) : (
            <p className="mt-6 flex h-10 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
              {t("contactSoon")}
            </p>
          )}
          <Features limits={[...ULTRA.limits]} features={[...ULTRA.features]} />
        </li>
      </ul>
    </div>
  );
}

function Features({ limits, features }: { limits: string[]; features: string[] }) {
  const t = useTranslations("plans");
  return (
    <ul className="mt-6 space-y-2.5 border-t pt-6 text-sm">
      {[...limits, ...features].map((key, i) => (
        <li key={key} className={cn("flex gap-2.5", i < limits.length && "font-medium")}>
          <Check className="mt-0.5 size-4 shrink-0 text-primary" />
          {t(key)}
        </li>
      ))}
    </ul>
  );
}
