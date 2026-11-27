"use client";

import { useTranslations } from "next-intl";
import { Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormat } from "@/i18n/use-format";

export interface ChartMonth {
  /** "2026-11" */
  month: string;
  kind: "past" | "current" | "future";
  subscriptions: number;
  contracts: number;
  expenses: number;
  estimate: number;
  total: number;
}

export const SERIES = [
  { key: "subscriptions", color: "var(--chart-1)" },
  { key: "contracts", color: "var(--chart-5)" },
  { key: "expenses", color: "var(--chart-2)" },
  { key: "estimate", color: "var(--forecast)" },
] as const;

const asDate = (month: string) => new Date(`${month}-15T12:00:00Z`);

/** Past months as recorded, this month and the ones ahead as forecast (shaded). */
export function ForecastChart({ data, currency }: { data: ChartMonth[]; currency: string }) {
  const t = useTranslations("forecast");
  const f = useFormat();
  const monthYear = new Intl.DateTimeFormat(f.locale, { month: "long", year: "numeric" });
  // Empty parts as null: the tooltip then lists only what the month has.
  const rows = data.map((m) => ({
    ...m,
    subscriptions: m.subscriptions || null,
    contracts: m.contracts || null,
    expenses: m.expenses || null,
    estimate: m.estimate || null,
  }));
  const current = data.find((m) => m.kind === "current")?.month;
  const last = data[data.length - 1]?.month;
  // The year goes on January and on the first bar, so 12 months ahead stay readable.
  const tick = (month: string, i: number) => {
    const label = f.month(asDate(month));
    return i === 0 || month.endsWith("-01") ? `${label} ${month.slice(2, 4)}` : label;
  };

  return (
    <div className="h-64 w-full" role="img" aria-label={t("chartAria", { count: data.length })}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 18, right: 4, left: 0, bottom: 0 }} barCategoryGap="18%">
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          {current && last && (
            <ReferenceArea
              x1={current}
              x2={last}
              fill="var(--forecast)"
              fillOpacity={0.07}
              label={{ value: t("forecastZone"), position: "insideTopLeft", fill: "var(--muted-foreground)", fontSize: 11 }}
            />
          )}
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={4}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickFormatter={tick}
          />
          <YAxis
            width={52}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-jetbrains)" }}
            tickFormatter={(v: number) => f.money(v, currency, { compact: true })}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.5 }}
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}
            labelStyle={{ color: "var(--muted-foreground)", textTransform: "capitalize" }}
            labelFormatter={(month) => monthYear.format(asDate(String(month)))}
            formatter={(v, key) => [f.money(Number(v), currency), t(`series_${String(key)}` as "series_estimate")]}
          />
          {SERIES.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="out"
              fill={s.color}
              fillOpacity={s.key === "estimate" ? 0.45 : 1}
              radius={i === SERIES.length - 1 ? [3, 3, 0, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
