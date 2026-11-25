"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PLANS } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export function PricingCards() {
  const [annual, setAnnual] = useState(false);

  return (
    <div>
      <div className="flex justify-center">
        <div role="group" aria-label="Billing period" className="inline-flex rounded-full border bg-card p-1 text-sm">
          {[
            { value: false, label: "Monthly" },
            { value: true, label: "Annual", note: "2 months free" },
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

      <ul className="mt-10 grid items-start gap-4 lg:grid-cols-3">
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
                  Most teams pick this
                </span>
              )}
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.blurb}</p>
              <p className="mt-6 flex items-baseline gap-1">
                <span className="num text-4xl font-semibold tracking-tight">
                  ${perMonth % 1 === 0 ? perMonth : perMonth.toFixed(2)}
                </span>
                <span className="text-sm text-muted-foreground">{p.monthly === 0 ? "forever" : "/month"}</span>
              </p>
              <p className="num mt-1 h-5 text-xs text-muted-foreground">
                {p.monthly > 0 && (annual ? `$${p.annual} billed yearly` : "flat, not per seat")}
              </p>

              <Link
                // Every plan starts with a workspace; paid plans are picked during setup or in Billing.
                href="/sign-up"
                className={buttonVariants({
                  variant: p.featured ? "default" : "outline",
                  className: "mt-6 h-10 w-full",
                })}
              >
                {p.cta}
              </Link>

              <ul className="mt-6 space-y-2.5 border-t pt-6 text-sm">
                {[...p.limits, ...p.features].map((f, i) => (
                  <li key={f} className={cn("flex gap-2.5", i < p.limits.length && "font-medium")}>
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
