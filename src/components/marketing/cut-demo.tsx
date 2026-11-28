"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { SAMPLE_SUBS } from "./sample";

/**
 * Six sample subscriptions to cancel and bring back; the yearly saving follows.
 * Renders both columns of its section: `children` (the section's words) sit above the saving.
 */
export function CutDemo({ children }: { children: React.ReactNode }) {
  const t = useTranslations("landing");
  const f = useFormat();
  const [off, setOff] = useState<Record<string, boolean>>({ asana: true, buffer: true });
  const cut = SAMPLE_SUBS.filter((s) => off[s.id]);
  const saved = cut.reduce((sum, s) => sum + s.eur * 12, 0);
  return (
    <>
      <div className="flex min-w-0 flex-[1_1_23.75rem] flex-col gap-5">
        {children}
        <div
          aria-live="polite"
          className="bg-night flex max-w-[26rem] flex-col gap-1.5 rounded-xl border-[1.5px] border-rule p-6 text-white shadow-[5px_5px_0_#ff5a1f]"
        >
          <p className="eyebrow text-ink-muted">{t("demoSaved")}</p>
          <p className="num text-[clamp(2.75rem,6vw,4.5rem)] leading-none font-semibold text-sun">{f.money(Math.round(saved), "EUR")}</p>
          <p className="text-[0.9375rem] text-ink-muted">{t("demoCount", { count: cut.length, total: SAMPLE_SUBS.length })}</p>
        </div>
      </div>
      <ul className="panel flex min-w-0 flex-[1_1_28.75rem] flex-col gap-2 p-2.5 shadow-raised sm:p-3">
        {SAMPLE_SUBS.map((s) => {
          const gone = !!off[s.id];
          return (
            <li
              key={s.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-3 transition-colors sm:px-4",
                gone ? "bg-sand" : "bg-paper",
              )}
            >
              <div className="flex min-w-0 flex-col">
                <span className={cn("text-[1.0625rem] font-semibold", gone && "line-through")}>{s.name}</span>
                <span className="text-sm text-muted-foreground">{t(s.cat)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 max-sm:w-full">
                <span className={cn("num text-base", gone && "line-through")}>{t("perMonth", { amount: f.money(s.eur, "EUR", { cents: true }) })}</span>
                <button
                  type="button"
                  aria-pressed={gone}
                  aria-label={t(gone ? "demoRestoreName" : "demoCancelName", { name: s.name })}
                  onClick={() => setOff((o) => ({ ...o, [s.id]: !gone }))}
                  className={cn(
                    "press-sm inline-flex min-h-10 min-w-24 items-center justify-center rounded-full px-4 text-sm font-semibold text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-rule",
                    gone ? "bg-white" : "bg-orange",
                  )}
                >
                  {t(gone ? "demoRestore" : "demoCancel")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
