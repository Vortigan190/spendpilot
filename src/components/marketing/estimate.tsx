"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { useFormat } from "@/i18n/use-format";
import { yearlyWaste } from "./sample";
import { label } from "./styles";

function Slider({
  text,
  shown,
  value,
  min,
  max,
  step,
  onChange,
}: {
  text: string;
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
      <label htmlFor={id} className="flex justify-between gap-4 font-medium">
        <span>{text}</span>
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
        className="h-11 w-full accent-primary"
      />
    </div>
  );
}

/** Three sliders on the left, the yearly figure they add up to on the right. */
export function Estimate() {
  const t = useTranslations("prospetto");
  const f = useFormat();
  const [count, setCount] = useState(25);
  const [average, setAverage] = useState(45);
  const [unused, setUnused] = useState(20);
  return (
    <div className="panel flex flex-wrap overflow-hidden shadow-raised">
      <div className="flex min-w-0 flex-[1_1_25rem] flex-col gap-4 p-6 md:p-11">
        <p className={label}>{t("estLabel")}</p>
        <h2 className="display text-[2.125rem]">{t("estTitle")}</h2>
        <Slider text={t("estCount")} shown={String(count)} value={count} min={1} max={100} step={1} onChange={setCount} />
        <Slider text={t("estAvg")} shown={f.money(average, "EUR")} value={average} min={5} max={300} step={5} onChange={setAverage} />
        <Slider text={t("estUnused")} shown={`${unused}%`} value={unused} min={0} max={60} step={5} onChange={setUnused} />
      </div>
      <div className="flex min-w-0 flex-[1_1_22.5rem] flex-col justify-center gap-3 bg-butter p-6 md:p-11">
        <p className={label}>{t("estResult")}</p>
        <p aria-live="polite" className="num text-[clamp(2.75rem,6vw,5rem)] leading-none font-medium whitespace-nowrap">
          {f.money(yearlyWaste(count, average, unused), "EUR")}
        </p>
        <p className="max-w-[23.75rem] text-[0.96875rem] leading-[1.55] text-body">{t("estNote")}</p>
      </div>
    </div>
  );
}
