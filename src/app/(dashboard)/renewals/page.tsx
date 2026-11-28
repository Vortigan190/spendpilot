import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, CalendarDays, CheckCircle2, CircleDashed } from "lucide-react";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { buttonVariants } from "@/components/ui/button";
import { currentLocale, getFormat } from "@/i18n/server";
import { requireMember } from "@/server/auth/session";
import { buildOutlook, DECIDE_DAYS } from "@/server/renewals/rules";
import { FxNoteLine } from "@/components/layout/fx-note";
import { inCurrency } from "@/lib/fx";
import { getRates } from "@/server/fx/rates";
import { listOrgSubscriptions } from "@/server/services/subscriptions";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("renewals"))("title") };
}

export default async function RenewalsPage() {
  const member = await requireMember();
  const [t, f, locale] = await Promise.all([getTranslations("renewals"), getFormat(), currentLocale()]);
  const now = new Date();
  // In the workspace's currency: other currencies converted at the ECB rate, or left out and counted.
  const { rows: subs, note: fx } = inCurrency(await listOrgSubscriptions(member.organizationId), member.organization.currency, await getRates());
  const o = buildOutlook(subs, member.organization.currency, now);
  const money = (n: number) => f.money(n, o.currency);
  const monthName = (key: string, style: "narrow" | "short" | "long") =>
    new Intl.DateTimeFormat(locale, { month: style, ...(style === "long" && { year: "numeric" }), timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
  const max = Math.max(1, ...o.months.map((m) => m.total));
  const horizon = new Date(now.getTime() + DECIDE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const decide = o.months.flatMap((m) => m.renewals).filter((r) => r.date <= horizon);
  const categoryMax = Math.max(1, ...o.byCategory.map((c) => c.total));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-pretty text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Link href="/calendar" className={buttonVariants({ variant: "outline" })}>
          <CalendarDays /> {t("toCalendar")}
        </Link>
      </div>

      <dl className="grid grid-cols-1 divide-y panel sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <dt className="eyebrow text-[10.5px] text-muted-foreground">{t("next12")}</dt>
          <dd className="figure mt-2 text-3xl font-medium">{money(o.total)}</dd>
          <dd className="mt-1 text-sm text-muted-foreground">{t("renewalsCount", { count: o.count })}</dd>
        </div>
        <div className="p-5">
          <dt className="eyebrow text-[10.5px] text-muted-foreground">{t("next30")}</dt>
          <dd className="figure mt-2 text-3xl font-medium">{money(o.next30.total)}</dd>
          <dd className="mt-1 text-sm text-muted-foreground">{t("renewalsCount", { count: o.next30.count })}</dd>
        </div>
        <div className="p-5">
          <dt className="eyebrow text-[10.5px] text-muted-foreground">{t("toReview")}</dt>
          <dd className={cn("figure mt-2 text-3xl font-medium", o.toReview > 0 && "text-warning")}>{o.toReview}</dd>
          <dd className="mt-1 text-sm text-muted-foreground">{o.toReview > 0 ? t("toReviewNote", { days: DECIDE_DAYS }) : t("toReviewNone")}</dd>
        </div>
      </dl>

      {o.count === 0 ? (
        <div className="panel border-dashed p-10 text-center">
          <p className="font-medium">{t("emptyTitle")}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
          <Link href="/subscriptions" className={buttonVariants({ variant: "outline", className: "mt-5" })}>
            {t("emptyCta")} <ArrowRight />
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <section aria-labelledby="by-month" className="min-w-0 panel p-5">
              <h2 id="by-month" className="font-medium">{t("byMonth")}</h2>
              <ol className="mt-6 grid h-48 grid-cols-12 items-end gap-1.5 sm:gap-2" aria-label={t("byMonthAria")}>
                {o.months.map((m) => (
                  <li key={m.key} className="flex h-full min-w-0 flex-col items-center justify-end gap-1" title={`${monthName(m.key, "long")}: ${money(m.total)}`}>
                    {m.total > 0 && <span className="num hidden text-[10px] text-muted-foreground md:block">{f.decimal(m.renewals.length)}</span>}
                    <span
                      className={cn("w-full rounded-t-[4px]", m.total > 0 ? "bg-primary" : "bg-muted")}
                      style={{ height: `${m.total > 0 ? Math.max(4, (m.total / max) * 100) : 2}%` }}
                    />
                    <span className="sr-only">{`${monthName(m.key, "long")}: ${money(m.total)}, ${t("renewalsCount", { count: m.renewals.length })}`}</span>
                  </li>
                ))}
              </ol>
              <ol aria-hidden className="mt-2 grid grid-cols-12 gap-1.5 text-center text-[10px] text-muted-foreground sm:gap-2">
                {o.months.map((m) => (
                  <li key={m.key} className="truncate uppercase">
                    <span className="sm:hidden">{monthName(m.key, "narrow")}</span>
                    <span className="hidden sm:inline">{monthName(m.key, "short").replace(".", "")}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs text-muted-foreground">{t("barsNote")}</p>
            </section>

            <section aria-labelledby="by-category" className="min-w-0 panel p-5">
              <h2 id="by-category" className="font-medium">{t("byCategory")}</h2>
              <ul className="mt-4 space-y-3">
                {o.byCategory.slice(0, 7).map((c) => (
                  <li key={c.name ?? "none"} className="text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.color ?? "var(--muted-foreground)" }} />
                        {c.name ?? t("noCategory")}
                      </span>
                      <span className="num shrink-0 text-muted-foreground">{money(c.total)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/70" style={{ width: `${(c.total / categoryMax) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section aria-labelledby="decide" className="space-y-2">
            <h2 id="decide" className="text-sm font-semibold">
              {t("decideTitle", { days: DECIDE_DAYS })} <span className="font-normal text-muted-foreground">({decide.length})</span>
            </h2>
            {decide.length === 0 ? (
              <p className="panel p-5 text-sm text-muted-foreground">{t("decideNone")}</p>
            ) : (
              <ul className="divide-y panel">
                {decide.map((r) => (
                  <li key={`${r.id}:${r.date}`}>
                    <Link href={`/subscriptions/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                      <SubscriptionLogo name={r.name} logoUrl={r.logoUrl} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium [overflow-wrap:anywhere]">{r.name}</p>
                        <p className="text-xs text-pretty text-muted-foreground">
                          {f.day(r.date, true)} · {f.relativeDays(r.date, now)} · {r.ownerName ?? t("noOwner")}
                        </p>
                      </div>
                      <span className={cn("stamp hidden sm:inline-flex", r.reviewed ? "bg-success/15 text-emerald-800 dark:text-success" : "bg-warning/15 text-amber-800 dark:text-warning")}>
                        {r.reviewed ? <CheckCircle2 className="size-3" /> : <CircleDashed className="size-3" />}
                        {r.reviewed ? t("reviewed") : t("notReviewed")}
                      </span>
                      <span className="num shrink-0 text-right text-sm font-medium sm:w-24">{money(r.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="months" className="space-y-2">
            <h2 id="months" className="text-sm font-semibold">{t("monthsTitle")}</h2>
            <ol className="grid grid-cols-1 gap-px overflow-hidden panel bg-border sm:grid-cols-2 lg:grid-cols-3">
              {o.months.map((m) => (
                <li key={m.key} className="min-w-0 bg-card p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="eyebrow text-[10.5px] text-muted-foreground">{monthName(m.key, "long")}</p>
                    {m.total > 0 && <p className="num text-sm font-medium">{money(m.total)}</p>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{m.renewals.length ? t("renewalsCount", { count: m.renewals.length }) : t("noneThisMonth")}</p>
                  {m.renewals.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-1.5">
                      {m.renewals.slice(0, 9).map((r) => (
                        <li key={`${r.id}:${r.date}`}>
                          <Link href={`/subscriptions/${r.id}`} title={`${r.name} · ${f.day(r.date)} · ${money(r.amount)}`} aria-label={`${r.name}, ${f.day(r.date)}, ${money(r.amount)}`}>
                            <SubscriptionLogo name={r.name} logoUrl={r.logoUrl} className="size-7" />
                          </Link>
                        </li>
                      ))}
                      {m.renewals.length > 9 && (
                        <li className="flex size-7 items-center justify-center rounded-lg border text-[10px] text-muted-foreground">+{m.renewals.length - 9}</li>
                      )}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <FxNoteLine note={fx} />

      {o.monthly.count > 0 && (
        <p className="text-sm text-muted-foreground">
          {t.rich("monthlyNote", {
            count: o.monthly.count,
            amount: money(o.monthly.total),
            a: (chunks) => (
              <Link href="/subscriptions" className="font-medium text-foreground underline-offset-2 hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
    </div>
  );
}
