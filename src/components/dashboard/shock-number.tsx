"use client";

import { animate, useMotionValue, useReducedMotion, useTransform, motion } from "motion/react";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";

interface ShockNumberProps {
  monthly: number;
  annual: number;
  mom: number | null;
  currency: string;
}

/** "The number you've been avoiding": big, centered, counts up on load. */
export function ShockNumber({ monthly, annual, mom, currency }: ShockNumberProps) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const f = useFormat();
  const reduce = useReducedMotion();
  const value = useMotionValue(reduce ? monthly : 0);
  const text = useTransform(value, (v) => f.money(Math.round(v), currency));

  useEffect(() => {
    if (reduce) {
      value.set(monthly);
      return;
    }
    const controls = animate(value, monthly, { duration: 1.4, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [monthly, reduce, value]);

  const up = (mom ?? 0) > 0;

  return (
    <section
      aria-label={t("shockAria")}
      className="relative overflow-hidden rounded-2xl border bg-card px-6 py-10 text-center shadow-sm"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)]"
      />
      <p className="relative text-sm text-muted-foreground">{t("shockLabel")}</p>
      <p className="relative mt-2 flex items-baseline justify-center gap-1">
        <motion.span className="num text-5xl font-semibold tracking-tight sm:text-6xl">{text}</motion.span>
        <span className="text-lg text-muted-foreground">{tc("perMonth")}</span>
      </p>
      <span className="sr-only">{t("perMonthSpoken", { amount: f.money(monthly, currency) })}</span>
      <div className="relative mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
        {mom !== null && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium",
              up ? "bg-danger/10 text-danger" : "bg-success/10 text-success",
            )}
          >
            {up ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
            <span className="num">{f.percent(mom)}</span> {t("vsLastMonth")}
          </span>
        )}
        <span className="text-muted-foreground">
          {t.rich("aYear", {
            amount: () => <span className="num font-medium text-foreground">{f.money(annual, currency)}</span>,
          })}
        </span>
      </div>
    </section>
  );
}
