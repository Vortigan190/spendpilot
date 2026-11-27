"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { INTL_LOCALE } from "@/i18n/config";
import { useFormat } from "@/i18n/use-format";
import { CALENDAR_KINDS, monthBounds, monthGrid, shiftMonth, type CalendarEvent, type CalendarKind } from "@/lib/calendar";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { CalendarFeedDialog } from "./calendar-feed";

/** One colour per kind of entry, always next to its name (never colour alone). */
const DOT: Record<CalendarKind, string> = {
  renewal: "bg-chart-1",
  trial: "bg-forecast",
  contract: "bg-chart-3",
  notice: "bg-danger",
  contractEnd: "bg-foreground/60",
  expense: "bg-chart-2",
};

/** How many entries a day shows in the grid before "+2 more". */
const CELL_MAX = 3;
const MONDAY = Date.UTC(2024, 0, 1); // a Monday, to name the weekdays from

interface CalendarViewProps {
  /** "2026-11", from the server's clock so the first render matches. */
  initialMonth: string;
  /** "2026-11-27" */
  today: string;
}

export function CalendarView({ initialMonth, today }: CalendarViewProps) {
  const trpc = useTRPC();
  const t = useTranslations("calendar");
  const f = useFormat();
  const [month, setMonth] = useState(initialMonth);
  const query = useQuery(trpc.calendar.month.queryOptions({ month }, { placeholderData: keepPreviousData }));

  const intl = INTL_LOCALE[f.locale];
  const monthName = useMemo(() => {
    const text = new Intl.DateTimeFormat(intl, { month: "long", year: "numeric", timeZone: "UTC" }).format(monthBounds(month).from);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }, [intl, month]);
  const weekdays = useMemo(() => {
    const short = new Intl.DateTimeFormat(intl, { weekday: "short", timeZone: "UTC" });
    const long = new Intl.DateTimeFormat(intl, { weekday: "long", timeZone: "UTC" });
    return Array.from({ length: 7 }, (_, i) => ({ short: short.format(MONDAY + i * 86_400_000), long: long.format(MONDAY + i * 86_400_000) }));
  }, [intl]);
  const weekdayOf = (day: string) => weekdays[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7];

  const events = useMemo(() => (query.data?.month === month ? query.data.events : (query.data?.events ?? [])), [query.data, month]);
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [events]);
  const days = [...byDay.keys()].sort();
  const weeks = monthGrid(month);
  const summary = query.data?.summary;
  const past = month < today.slice(0, 7);
  const amounts = (rows: { currency: string; amount: number }[]) => (rows.length ? rows.map((r) => f.money(r.amount, r.currency)).join(" + ") : f.money(0));
  const usedKinds = CALENDAR_KINDS.filter((k) => events.some((e) => e.kind === k));
  // In the current month the list starts from today; what is overdue stays in sight.
  const current = month === today.slice(0, 7);
  const ahead = days.filter((day) => !current || day >= today || byDay.get(day)!.some((e) => e.overdue));
  const earlier = days.filter((day) => !ahead.includes(day));

  const dayRow = (day: string) => {
    const list = byDay.get(day)!;
    const w = weekdayOf(day);
    return (
      <li key={day} className={cn("flex gap-3 p-3 sm:gap-5 sm:p-4", day === today && "bg-accent/40")}>
        <div className="w-11 shrink-0 pt-0.5 text-center">
          <span className={cn("figure block text-2xl leading-none font-medium", day < today && "text-muted-foreground")}>{Number(day.slice(8))}</span>
          <span className="eyebrow mt-1 block text-[9.5px] text-muted-foreground" title={w.long}>
            {w.short}
          </span>
        </div>
        <ul className="min-w-0 flex-1 space-y-0.5" aria-label={t("dayCount", { count: list.length })}>
          {list.map((e) => (
            <li key={e.id}>
              <Link href={e.href} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[e.kind])} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{e.title}</span>
                  <span className={cn("block text-xs", e.overdue ? "text-danger" : "text-muted-foreground")}>
                    {t(`kind_${e.kind}`)}
                    {e.overdue && ` · ${t("overdue")}`}
                  </span>
                </span>
                {e.amount !== null && e.currency && <span className="num shrink-0 text-sm font-medium">{f.money(e.amount, e.currency, { cents: true })}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-pretty text-muted-foreground">{t("subtitle")}</p>
        </div>
        <CalendarFeedDialog />
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label={t("prev")} onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon" aria-label={t("next")} onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight />
          </Button>
        </div>
        <h2 className="font-display text-2xl font-medium tracking-tight" aria-live="polite">
          {monthName}
        </h2>
        {month !== today.slice(0, 7) && (
          <Button variant="ghost" size="sm" onClick={() => setMonth(today.slice(0, 7))}>
            {t("today")}
          </Button>
        )}
      </div>

      {query.isPending ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : query.isError || !summary ? (
        <p className="panel px-4 py-6 text-sm text-danger">{query.error?.message}</p>
      ) : (
        <>
          <dl className="panel grid grid-cols-1 gap-px overflow-hidden bg-border sm:grid-cols-3">
            <div className="bg-card p-4 sm:p-5">
              <dt className="eyebrow text-[10px] text-muted-foreground">{past ? t("sumTotal") : t("sumDue")}</dt>
              <dd className="figure mt-2 text-3xl font-medium break-words">{amounts(past ? summary.total : summary.due)}</dd>
              <dd className={cn("mt-1 text-xs", summary.overdue > 0 ? "text-danger" : "text-muted-foreground")}>
                {summary.overdue > 0 ? t("sumOverdue", { count: summary.overdue }) : t("sumOnTime")}
              </dd>
            </div>
            <div className="bg-card p-4 sm:p-5">
              <dt className="eyebrow text-[10px] text-muted-foreground">{t("sumRenewals")}</dt>
              <dd className="figure mt-2 text-3xl font-medium">{summary.renewals}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{t("sumRenewalsNote")}</dd>
            </div>
            <div className="bg-card p-4 sm:p-5">
              <dt className="eyebrow text-[10px] text-muted-foreground">{t("sumDeadlines")}</dt>
              <dd className={cn("figure mt-2 text-3xl font-medium", summary.deadlines > 0 && "text-danger")}>{summary.deadlines}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{t("sumDeadlinesNote")}</dd>
            </div>
          </dl>

          {/* The month as a grid: wide screens only. On a phone the list below says the same. */}
          <div className="panel hidden overflow-hidden md:block">
            <table className="w-full table-fixed border-collapse" aria-label={t("gridAria", { month: monthName })}>
              <thead>
                <tr className="border-b bg-muted/50">
                  {weekdays.map((w) => (
                    <th key={w.long} scope="col" className="eyebrow px-2 py-2 text-left text-[10px] text-muted-foreground">
                      <abbr title={w.long} className="no-underline">
                        {w.short}
                      </abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week[0]} className="border-b last:border-b-0">
                    {week.map((day) => {
                      const inMonth = day.startsWith(month);
                      const list = inMonth ? (byDay.get(day) ?? []) : [];
                      return (
                        <td key={day} className={cn("h-28 border-r align-top last:border-r-0", inMonth ? "bg-card" : "bg-muted/40")}>
                          <div className="p-1.5">
                            <span
                              className={cn(
                                "figure flex size-6 items-center justify-center rounded-full text-sm",
                                !inMonth && "text-muted-foreground/60",
                                day === today && "bg-ink font-semibold text-ink-foreground",
                              )}
                              aria-current={day === today ? "date" : undefined}
                            >
                              {Number(day.slice(8))}
                            </span>
                            <ul className="mt-1 space-y-0.5">
                              {list.slice(0, CELL_MAX).map((e) => (
                                <li key={e.id}>
                                  <Link
                                    href={e.href}
                                    title={`${t(`kind_${e.kind}`)}: ${e.title}`}
                                    className={cn(
                                      "flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] leading-4 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                                      e.overdue && "text-danger",
                                      day < today && !e.overdue && "text-muted-foreground",
                                    )}
                                  >
                                    <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[e.kind])} />
                                    <span className="min-w-0 flex-1 truncate">{e.title}</span>
                                    {e.amount !== null && e.currency && <span className="num shrink-0 text-muted-foreground max-lg:hidden">{f.money(e.amount, e.currency)}</span>}
                                  </Link>
                                </li>
                              ))}
                              {list.length > CELL_MAX && <li className="px-1 text-[11px] text-muted-foreground">{t("more", { count: list.length - CELL_MAX })}</li>}
                            </ul>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {usedKinds.length > 0 && (
            <ul aria-label={t("legend")} className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {usedKinds.map((k) => (
                <li key={k} className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("size-2 rounded-full", DOT[k])} />
                  {t(`kind_${k}`)}
                </li>
              ))}
            </ul>
          )}

          <section aria-labelledby="agenda-title">
            <h2 id="agenda-title" className="eyebrow text-muted-foreground">
              {current ? t("agendaFromToday") : t("agenda")}
            </h2>
            {days.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed bg-card px-6 py-12 text-center">
                <p className="font-medium">{t("empty", { month: monthName })}</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-pretty text-muted-foreground">{t("emptyBody")}</p>
              </div>
            ) : (
              <>
                {ahead.length > 0 ? <ol className="panel mt-3 divide-y">{ahead.map(dayRow)}</ol> : <p className="panel mt-3 px-4 py-5 text-sm text-muted-foreground">{t("agendaNothingAhead")}</p>}
                {/* This month's days already behind us: one tap away, not in the way. */}
                {earlier.length > 0 && (
                  <details className="group mt-3">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground focus-visible:underline [&::-webkit-details-marker]:hidden">
                      <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                      {t("agendaEarlier", { count: earlier.length })}
                    </summary>
                    <ol className="panel mt-3 divide-y">{earlier.map(dayRow)}</ol>
                  </details>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
