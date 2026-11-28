"use client";

// The three parts of the landing that move with the visitor: the running
// counter, the "cut something" demo and the waste calculator.
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { SAMPLE_SUBS, spentSince, yearlyWaste } from "./sample";
import { popCard, stillCard } from "./styles";

/** Euro spent by the example company since this page opened. Starts at zero on the server. */
export function BurnCounter() {
  const f = useFormat();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - start) / 1000), 120);
    return () => clearInterval(timer);
  }, []);
  return (
    <p
      aria-hidden
      className="num text-[clamp(3rem,13vw,13.125rem)] leading-none font-semibold whitespace-nowrap text-sun [text-shadow:0.03em_0.03em_0_#ff3d8b]"
    >
      € {f.decimal(spentSince(seconds), 4)}
    </p>
  );
}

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
        <div className={cn(popCard, "flex max-w-[28.75rem] flex-col gap-1.5 bg-ink p-7 text-white")} aria-live="polite">
          <p className="eyebrow text-[0.8125rem] text-ink-muted">{t("demoSaved")}</p>
          <p className="num text-[clamp(3.25rem,7vw,6rem)] leading-none font-semibold text-sun">{f.money(Math.round(saved), "EUR")}</p>
          <p className="text-base text-ink-muted">{t("demoCount", { count: cut.length, total: SAMPLE_SUBS.length })}</p>
        </div>
      </div>
      <ul className={cn(stillCard, "flex min-w-0 flex-[1_1_28.75rem] flex-col gap-2.5 bg-white p-2.5 text-ink sm:p-3.5")}>
        {SAMPLE_SUBS.map((s) => {
          const gone = !!off[s.id];
          return (
            <li
              key={s.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-[1.125rem] border-2 border-ink px-3 py-3 transition-colors sm:px-4 sm:py-3.5",
                gone ? "bg-sand" : "bg-paper",
              )}
            >
              <div className="flex min-w-0 flex-col">
                <span className={cn("text-lg font-semibold", gone && "line-through")}>{s.name}</span>
                <span className="text-sm text-[#4a4350]">{t(s.cat)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 max-sm:w-full">
                <span className={cn("num text-[1.0625rem]", gone && "line-through")}>{t("perMonth", { amount: f.money(s.eur, "EUR", { cents: true }) })}</span>
                <button
                  type="button"
                  aria-pressed={gone}
                  aria-label={t(gone ? "demoRestoreName" : "demoCancelName", { name: s.name })}
                  onClick={() => setOff((o) => ({ ...o, [s.id]: !gone }))}
                  className={cn(
                    "press inline-flex min-h-11 min-w-24 items-center justify-center rounded-full px-4 text-[0.9375rem] font-semibold text-ink outline-none [--line:#14091f] [--pop:#14091f] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink",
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

function Slider({
  label,
  shown,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  shown: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="flex justify-between gap-4 text-lg font-semibold">
        <span>{label}</span>
        <span className="num">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-full accent-ink"
      />
    </div>
  );
}

/** Three sliders and the yearly figure they add up to. `children` is what sits under the figure. */
export function WasteCalculator({ children }: { children: React.ReactNode }) {
  const t = useTranslations("landing");
  const f = useFormat();
  const [count, setCount] = useState(25);
  const [average, setAverage] = useState(45);
  const [unused, setUnused] = useState(20);
  return (
    <>
      <div className={cn(stillCard, "flex min-w-0 flex-[1_1_23.75rem] flex-col gap-3.5 bg-white p-7 text-ink md:p-9")}>
        <h2 className="display text-[clamp(2.5rem,5vw,4.5rem)]">{t("calcTitle")}</h2>
        <Slider label={t("calcCount")} shown={String(count)} value={count} min={1} max={100} step={1} onChange={setCount} />
        <Slider label={t("calcAvg")} shown={f.money(average, "EUR")} value={average} min={5} max={300} step={5} onChange={setAverage} />
        <Slider label={t("calcUnused")} shown={`${unused}%`} value={unused} min={0} max={60} step={5} onChange={setUnused} />
      </div>
      <div className="flex min-w-0 flex-[1_1_26.25rem] flex-col gap-3.5">
        <p>
          <span className="inline-flex rounded-full border-[3px] border-ink bg-white px-4 py-2 text-[0.9375rem] leading-tight font-semibold">{t("calcChip")}</span>
        </p>
        <p
          aria-live="polite"
          className="num text-[clamp(3rem,11vw,10.625rem)] leading-none font-semibold whitespace-nowrap text-white [-webkit-text-stroke:2px_#14091f] [text-shadow:0.035em_0.035em_0_#14091f]"
        >
          {f.money(yearlyWaste(count, average, unused), "EUR")}
        </p>
        {children}
      </div>
    </>
  );
}
