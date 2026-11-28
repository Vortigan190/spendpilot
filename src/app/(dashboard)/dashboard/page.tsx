import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, CalendarClock, Check, CreditCard, Gauge, Inbox, Lock, Plus, Receipt } from "lucide-react";
import { hasFeature, PLAN_LIMITS } from "@/lib/plans";
import { BudgetBadge, BudgetBar } from "@/components/budgets/budget-bar";
import { CategoryBreakdown } from "@/components/dashboard/category-breakdown";
import { WelcomeBanner } from "@/components/dashboard/welcome";
import { buttonVariants } from "@/components/ui/button";
import { ShockNumber } from "@/components/dashboard/shock-number";
import { FxNoteLine } from "@/components/layout/fx-note";
import { SpendChart } from "@/components/dashboard/spend-chart";
import { HealthScoreRing } from "@/components/health/health-score-ring";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getFormat } from "@/i18n/server";
import { api } from "@/trpc/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("dashboard"))("title") };
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { welcome } = await searchParams;
  const caller = await api();
  const [o, org, expenses, budgets, t, f] = await Promise.all([
    caller.organization.overview(),
    caller.organization.current(),
    caller.expense.summary(),
    caller.budget.list(),
    getTranslations("dashboard"),
    getFormat(),
  ]);
  const isAdmin = org.me.role === "OWNER" || org.me.role === "ADMIN";
  const canEdit = org.me.role !== "VIEWER";

  // Brand-new workspace: nothing to chart yet, so the page is the list of first things to do.
  if (o.activeCount === 0 && o.pendingCount === 0) {
    const members = await caller.organization.members();
    const steps = [
      { key: "Subscription", href: "/subscriptions/new", done: false, show: canEdit },
      { key: "Expense", href: "/expenses", done: expenses.total > 0, show: canEdit },
      { key: "Scan", href: "/scanner", done: false, show: canEdit && hasFeature(org.plan, "emailScanner") },
      { key: "Budget", href: "/budgets", done: budgets.budgets.length > 0, show: isAdmin || org.me.role === "MANAGER" },
      { key: "Team", href: "/team", done: members.length > 1, show: isAdmin && PLAN_LIMITS[org.plan].users > 1 },
    ].filter((s) => s.show);
    return (
      <div className="space-y-6">
        {welcome && <WelcomeBanner />}
        <section className="panel overflow-hidden">
          <div className="relative overflow-hidden bg-ink px-5 py-8 text-ink-foreground sm:px-8 sm:py-10">
            <div aria-hidden className="guilloche-rosette pointer-events-none absolute -top-32 -right-24 size-[26rem] text-brass/25" />
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--ink)_45%,transparent_100%)]" />
            <div className="relative max-w-xl">
              <p className="eyebrow text-brass">{t("startEyebrow")}</p>
              <h1 className="mt-3 text-3xl font-medium tracking-tight text-balance sm:text-4xl">{t("emptyTitle")}</h1>
              <p className="mt-3 text-pretty text-ink-muted">{t("emptyBody")}</p>
            </div>
          </div>
          {steps.length > 0 ? (
            <ul className="divide-y">
              {steps.map((s) => (
                <li key={s.key}>
                  <Link href={s.href} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-muted/50 sm:px-8">
                    <span
                      aria-hidden
                      className={
                        s.done
                          ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-success text-white"
                          : "size-6 shrink-0 rounded-full border-2 border-input"
                      }
                    >
                      {s.done && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {t(`start${s.key}Title`)}
                        {s.done && <span className="sr-only"> ({t("startDone")})</span>}
                      </span>
                      <span className="block text-sm text-pretty text-muted-foreground">{t(`start${s.key}Body`)}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-muted-foreground sm:px-8">{t("startViewer")}</p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="eyebrow text-muted-foreground">{t("asOf", { date: f.day(new Date(), true) })}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{t("title")}</h1>
        </div>
        {canEdit && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Link href="/expenses?new=1" className={buttonVariants({ variant: "outline" })}>
              <Plus /> <span className="sm:hidden">{t("addExpenseMini")}</span>
              <span className="max-sm:hidden">{t("addExpense")}</span>
            </Link>
            <Link href="/subscriptions/new" className={buttonVariants()}>
              <Plus /> <span className="sm:hidden">{t("addSubscriptionMini")}</span>
              <span className="max-sm:hidden">{t("addSubscriptionShort")}</span>
            </Link>
          </div>
        )}
      </header>
      {welcome && <WelcomeBanner />}
      {!org.onboarded && isAdmin && !welcome && (
        <Link
          href="/onboarding"
          className="flex items-center gap-3 panel px-4 py-3 text-sm transition-colors hover:bg-muted"
        >
          <span className="flex-1">
            <strong>{t("finishSetup")}</strong> {t("finishSetupBody")}
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}
      {o.pendingCount > 0 && (
        <Link
          href="/subscriptions?status=PENDING_REVIEW"
          className="flex items-center gap-3 rounded-xl border border-primary/30 bg-accent px-4 py-3 text-sm text-accent-foreground transition-colors hover:bg-accent/70"
        >
          <Inbox className="size-4 shrink-0" />
          <span className="flex-1">{t("pendingFound", { count: o.pendingCount })}</span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      <ShockNumber monthly={o.monthly} annual={o.annual} mom={o.mom} currency={o.currency} savings={o.savings} idleSeats={o.idleSeats} />
      <FxNoteLine note={o.fx} className="-mt-3 text-xs text-pretty text-muted-foreground" />

      {/* The summary line of a statement: four figures, each a way into its page. */}
      <div className="panel grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4">
        <Fact
          href="/subscriptions"
          icon={<CreditCard className="size-3.5" />}
          label={t("activeSubscriptions")}
          value={String(o.activeCount)}
          hint={o.pendingCount > 0 ? t("factPending", { count: o.pendingCount }) : t("factAllConfirmed")}
        />
        <Fact
          href="/calendar"
          icon={<CalendarClock className="size-3.5" />}
          label={t("renewals7")}
          value={String(o.renewals7)}
          hint={o.renewals7 > 0 ? t("factRenewalsCheck") : t("factRenewalsNone")}
          tone={o.renewals7 > 0 ? "warning" : undefined}
        />
        {/* One-off and running costs: shown apart, so the SaaS run-rate above stays a run-rate. */}
        <Fact
          href="/expenses"
          className="max-lg:col-span-2"
          icon={<Receipt className="size-3.5" />}
          label={t("otherExpenses")}
          value={expenses.total > 0 ? f.money(expenses.thisMonth, expenses.currency) : "—"}
          hint={
            expenses.total === 0
              ? t("otherExpensesEmpty")
              : [
                  t("otherExpensesToPay", { amount: f.money(expenses.toPay, expenses.currency) }),
                  expenses.overdue.count > 0 ? t("otherExpensesOverdue", { count: expenses.overdue.count }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
          }
          tone={expenses.overdue.count > 0 ? "danger" : undefined}
        />
        <Link
          href={o.health ? "/health" : "/settings/billing"}
          className="flex items-center gap-4 bg-card p-4 transition-colors hover:bg-muted/50 max-lg:col-span-2 sm:p-5"
        >
          {o.health ? (
            <HealthScoreRing score={o.health.score} grade={o.health.grade} tone={o.health.tone} size={64} />
          ) : (
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Lock className="size-5" />
            </span>
          )}
          <span className="min-w-0">
            <span className="eyebrow block text-[10px] text-muted-foreground">{t("healthScore")}</span>
            <span className="mt-1 block text-sm text-pretty">
              {o.health ? (o.health.issues === 0 ? t("healthNothing") : t("healthIssues", { count: o.health.issues })) : t("healthLocked")}
            </span>
          </span>
        </Link>
      </div>

      {/* The budgets closest to their limit. */}
      {(budgets.budgets.length > 0 || isAdmin || org.me.role === "MANAGER") && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Gauge className="size-4 text-muted-foreground" /> {t("budgets")}
            </CardTitle>
            <Link href="/budgets" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              {budgets.budgets.length ? t("budgetsAll") : t("budgetsSetUp")} <ArrowRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent>
            {budgets.budgets.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("budgetsEmpty")}</p>
            ) : (
              <ul className="space-y-4">
                {[...budgets.budgets]
                  .sort((a, b) => b.progress.ratio - a.progress.ratio)
                  .slice(0, 3)
                  .map((b) => (
                    <li key={b.id}>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium">{b.name}</span>
                          <BudgetBadge level={b.progress.level} willExceed={b.progress.willExceed} />
                        </span>
                        <span className="num text-muted-foreground">
                          {f.money(b.progress.spent, b.currency)} / {f.money(b.amount, b.currency)}
                        </span>
                      </div>
                      <BudgetBar
                        thin
                        ratio={b.progress.ratio}
                        committedRatio={b.amount > 0 ? b.progress.committed / b.amount : 0}
                        warnAt={b.warnAt}
                        level={b.progress.level}
                      />
                    </li>
                  ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("trend")}</CardTitle>
        </CardHeader>
        <CardContent>
          <SpendChart data={o.series} currency={o.currency} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("byCategory")}</CardTitle>
          </CardHeader>
          <CardContent>
            <CategoryBreakdown data={o.categories} currency={o.currency} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("upcoming")}</CardTitle>
          </CardHeader>
          <CardContent>
            {o.upcoming.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">{t("noUpcoming")}</p>
            ) : (
              <ul className="divide-y">
                {o.upcoming.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/subscriptions/${s.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted"
                    >
                      <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{s.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {f.day(s.nextRenewalDate)} · {f.relativeDays(s.nextRenewalDate)}
                        </span>
                      </span>
                      <span className="num text-sm font-medium">{f.money(s.amount, s.currency, { cents: true })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/subscriptions"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              {t("viewAll")} <ArrowRight className="size-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const FACT_TONE = { warning: "text-amber-800 dark:text-warning", danger: "text-danger" } as const;

/** One cell of the summary line: a label, a headline figure, a line of context. */
function Fact({
  href,
  icon,
  label,
  value,
  hint,
  tone,
  className = "",
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone?: keyof typeof FACT_TONE;
  className?: string;
}) {
  return (
    <Link href={href} className={`group flex min-w-0 flex-col bg-card p-4 transition-colors hover:bg-muted/50 sm:p-5 ${className}`}>
      <span className="eyebrow flex items-center gap-1.5 text-[10px] text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="figure mt-2 text-3xl font-medium">{value}</span>
      <span className={`mt-1 text-xs text-pretty ${tone ? FACT_TONE[tone] : "text-muted-foreground"}`}>{hint}</span>
    </Link>
  );
}
