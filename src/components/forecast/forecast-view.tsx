"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { TrendingUp } from "lucide-react";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { HORIZONS, type Horizon } from "@/server/forecast/rules";
import { useTRPC } from "@/trpc/client";
import { ForecastChart, SERIES } from "./forecast-chart";

const LEVEL: Record<"ok" | "warning" | "over", string> = {
  ok: "bg-success/15 text-emerald-800 dark:text-success",
  warning: "bg-warning/15 text-amber-800 dark:text-warning",
  over: "bg-danger/15 text-danger",
};
const BAR: Record<"ok" | "warning" | "over", string> = { ok: "bg-primary", warning: "bg-warning", over: "bg-danger" };

const HREF = { subscription: (id: string) => `/subscriptions/${id}`, contract: () => "/contracts", expense: () => "/expenses" } as const;

export function ForecastView() {
  const trpc = useTRPC();
  const t = useTranslations("forecast");
  const f = useFormat();
  const { org, can } = useOrganization();
  const [horizon, setHorizon] = useState<Horizon>(6);
  const allowed = !!org && can("forecast");
  const query = useQuery(trpc.forecast.get.queryOptions({ horizon }, { enabled: allowed }));

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      {allowed && (
        <NativeSelect aria-label={t("horizon")} value={horizon} onChange={(e) => setHorizon(Number(e.target.value) as Horizon)} className="w-auto">
          {HORIZONS.map((h) => (
            <option key={h} value={h}>
              {t("horizonOption", { count: h })}
            </option>
          ))}
        </NativeSelect>
      )}
    </div>
  );

  if (!org) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (!allowed) {
    return (
      <div className="space-y-6">
        {header}
        <UpgradePrompt feature="forecast" pitch={t("pitch")} />
      </div>
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="space-y-6">
        {header}
        <p className="text-sm text-danger">{t("loadError")}</p>
      </div>
    );
  }

  const data = query.data;
  const money = (n: number) => f.money(n, data.currency);
  const now = data.months.find((m) => m.kind === "current")!;
  const nothing = data.months.every((m) => m.total === 0) && data.budgets.length === 0;
  if (nothing) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <TrendingUp className="size-5" />
          </span>
          <h2 className="mt-4 font-semibold">{t("empty")}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
        </div>
      </div>
    );
  }

  const stillToCome = Math.max(0, now.total - (now.spentSoFar ?? 0) - now.estimate);

  return (
    <div className="space-y-6">
      {header}
      {data.otherCurrencies > 0 && <p className="text-sm text-muted-foreground">{t("otherCurrencies", { count: data.otherCurrencies })}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("thisMonth")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="num text-3xl font-semibold">{money(now.total)}</p>
              <p className="text-sm text-muted-foreground">{t("expectedTotal")}</p>
            </div>
            <dl className="space-y-1 text-sm">
              <Row label={t("spentSoFar")} value={money(now.spentSoFar ?? 0)} />
              <Row label={t("stillToCome")} value={money(stillToCome)} />
              <Row label={t("estimated")} value={money(now.estimate)} forecast />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("ahead", { count: horizon })}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="num text-3xl font-semibold">{money(data.ahead.total)}</p>
              <p className="text-sm text-muted-foreground">
                {t("aheadScheduled", { amount: money(data.ahead.scheduled) })} · {t("aheadEstimate", { amount: money(data.ahead.estimate) })}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              {data.typical
                ? data.typical.months >= 3
                  ? t("typicalMedian", { amount: money(data.typical.amount), count: data.typical.months })
                  : t("typicalAverage", { amount: money(data.typical.amount), count: data.typical.months })
                : t("noTypical")}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {SERIES.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color, opacity: s.key === "estimate" ? 0.45 : 1 }} />
                {t(`series_${s.key}`)}
              </li>
            ))}
          </ul>
          <ForecastChart data={data.months} currency={data.currency} />
          <table className="w-full text-sm">
            <caption className="sr-only">{t("chartTitle")}</caption>
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="py-2 text-left font-medium">{t("colMonth")}</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">{t("colScheduled")}</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">{t("colEstimate")}</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">{t("colTotal")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.months
                .filter((m) => m.kind !== "past")
                .map((m) => (
                  <tr key={m.month}>
                    <th scope="row" className="py-1.5 text-left font-normal whitespace-nowrap capitalize">
                      {new Intl.DateTimeFormat(f.locale, { month: "short", year: "numeric" }).format(new Date(`${m.month}-15T12:00:00Z`))}
                    </th>
                    <td className="num py-1.5 pl-3 text-right">{money(m.subscriptions + m.contracts + m.expenses)}</td>
                    <td className="num py-1.5 pl-3 text-right text-forecast">{m.estimate ? money(m.estimate) : "—"}</td>
                    <td className="num py-1.5 pl-3 text-right font-medium">{money(m.total)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("upcomingTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("upcomingEmpty")}</p>
            ) : (
              <ul className="divide-y">
                {data.upcoming.map((c) => (
                  <li key={`${c.kind}-${c.id}-${new Date(c.date).toISOString()}`} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="num w-14 shrink-0 text-xs text-muted-foreground">{f.day(c.date)}</span>
                    <span className="min-w-0 flex-1">
                      <Link href={HREF[c.kind](c.id)} className="block truncate font-medium hover:underline">
                        {c.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">{t(`kind_${c.kind}`)}</span>
                    </span>
                    <span className="num shrink-0 font-medium">{money(c.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("budgetsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data.budgets.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("budgetsEmpty")}{" "}
                <Link href="/budgets" className="text-primary hover:underline">
                  {t("budgetsCreate")}
                </Link>
              </p>
            ) : (
              <ul className="space-y-4">
                {data.budgets.map((b) => {
                  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / (b.amount || 1)) * 100))}%`;
                  const bm = (n: number) => f.money(n, b.currency);
                  return (
                    <li key={b.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <Link href="/budgets" className="min-w-0 truncate text-sm font-medium hover:underline">
                          {b.name}
                        </Link>
                        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", LEVEL[b.level])}>
                          {b.level === "over" ? t("level_over", { amount: bm(b.projected - b.amount) }) : t(`level_${b.level}`)}
                        </span>
                      </div>
                      <div
                        role="meter"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(b.ratio * 100)}
                        aria-label={b.name}
                        className="relative h-2.5 overflow-hidden rounded-full bg-muted"
                      >
                        <span className="absolute inset-y-0 left-0 bg-forecast/40" style={{ width: pct(b.projected) }} />
                        <span className={cn("absolute inset-y-0 left-0 opacity-40", BAR[b.level])} style={{ width: pct(b.committed) }} />
                        <span className={cn("absolute inset-y-0 left-0", BAR[b.level])} style={{ width: pct(b.spent) }} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t("budgetLine", { projected: bm(b.projected), amount: bm(b.amount), date: f.day(b.periodEnd, true) })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t("budgetDetail", { spent: bm(b.spent), committed: bm(b.committed), estimate: bm(b.estimate) })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <section className="rounded-xl border bg-card p-4 text-sm">
        <h2 className="font-medium">{t("howTitle")}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>{t("how1")}</li>
          <li>{t("how2")}</li>
          <li>{t("how3")}</li>
          <li>{t("how4")}</li>
        </ul>
      </section>
    </div>
  );
}

function Row({ label, value, forecast }: { label: string; value: string; forecast?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("num font-medium", forecast && "text-forecast")}>{value}</dd>
    </div>
  );
}
