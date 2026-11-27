"use client";

import { animate, useMotionValue, useReducedMotion, useTransform, motion } from "motion/react";
import { useEffect } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";

interface ShockNumberProps {
  monthly: number;
  annual: number;
  mom: number | null;
  currency: string;
  /** What the last twelve months of cancellations no longer cost a year. */
  savings: { yearly: number; count: number };
  /** Seats paid for and not used, on tools still running: what they cost a year. */
  idleSeats: { yearly: number; seats: number; tools: number };
}

/**
 * The headline of the dashboard, set like the face of a statement: what the
 * software costs a month, in ink, over a guilloché rosette. The figure counts
 * up once on load.
 */
export function ShockNumber({ monthly, annual, mom, currency, savings, idleSeats }: ShockNumberProps) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const f = useFormat();
  const reduce = useReducedMotion();
  // Starts at 0 on the server and in the browser alike, so the two renders match.
  const value = useMotionValue(0);
  const text = useTransform(value, (v) => f.money(Math.round(v), currency));

  useEffect(() => {
    if (reduce) {
      value.set(monthly);
      return;
    }
    const controls = animate(value, monthly, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [monthly, reduce, value]);

  const up = (mom ?? 0) > 0;

  return (
    <section aria-label={t("shockAria")} className="relative overflow-hidden rounded-xl bg-ink text-ink-foreground shadow-raised">
      <div aria-hidden className="guilloche-rosette pointer-events-none absolute -top-36 -right-28 size-[30rem] text-brass/25 sm:-right-16" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--ink)_38%,transparent_100%)] sm:bg-[linear-gradient(90deg,var(--ink)_30%,transparent_78%)]" />
      <div className="relative grid gap-8 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="min-w-0">
          <p className="eyebrow text-brass">{t("shockEyebrow")}</p>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
            <motion.span className="figure text-[3.25rem] leading-none font-medium sm:text-7xl">{text}</motion.span>
            <span className="text-base text-ink-muted">{tc("perMonth")}</span>
          </p>
          <span className="sr-only">{t("perMonthSpoken", { amount: f.money(monthly, currency) })}</span>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {mom !== null && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium",
                  up ? "border-[#ff9d92]/30 bg-[#ff9d92]/10 text-[#ffb3aa]" : "border-[#6fdcae]/30 bg-[#6fdcae]/10 text-[#8ee6c0]",
                )}
              >
                {up ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
                <span className="num">{f.percent(mom)}</span> {t("vsLastMonth")}
              </span>
            )}
            <span className="text-ink-muted">{t("shockNote")}</span>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-t border-white/10 pt-5 lg:min-w-64 lg:grid-cols-1 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <div>
            <dt className="eyebrow text-[10px] text-ink-muted">{t("perYear")}</dt>
            <dd className="figure mt-1 text-2xl font-medium">{f.money(annual, currency)}</dd>
          </div>
          <div>
            <dt className="eyebrow text-[10px] text-ink-muted">{t("savedYear")}</dt>
            <dd className="figure mt-1 text-2xl font-medium text-[#8ee6c0]">{f.money(savings.yearly, currency)}</dd>
            <dd className="mt-0.5 text-xs text-ink-muted">{savings.count > 0 ? t("savedFrom", { count: savings.count }) : t("savedNone")}</dd>
          </div>
          {idleSeats.yearly > 0 && (
            <div className="col-span-2 lg:col-span-1">
              <dt className="eyebrow text-[10px] text-ink-muted">{t("idleSeatsYear")}</dt>
              <dd className="figure mt-1 text-2xl font-medium text-brass">{f.money(idleSeats.yearly, currency)}</dd>
              <dd className="mt-0.5 text-xs text-ink-muted">
                <Link href="/alerts" className="underline-offset-2 hover:text-ink-foreground hover:underline">
                  {t("idleSeatsFrom", { seats: idleSeats.seats, tools: idleSeats.tools })}
                </Link>
              </dd>
            </div>
          )}
        </dl>
      </div>
    </section>
  );
}
