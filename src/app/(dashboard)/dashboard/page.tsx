import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, CalendarClock, CreditCard, Gauge, Inbox, Lock, Receipt } from "lucide-react";
import { BudgetBadge, BudgetBar } from "@/components/budgets/budget-bar";
import { CategoryBreakdown } from "@/components/dashboard/category-breakdown";
import { WelcomeBanner } from "@/components/dashboard/welcome";
import { buttonVariants } from "@/components/ui/button";
import { ShockNumber } from "@/components/dashboard/shock-number";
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

  // Brand-new workspace: nothing to chart yet, so point at the two ways in.
  if (o.activeCount === 0 && o.pendingCount === 0) {
    return (
      <div className="space-y-6">
        {welcome && <WelcomeBanner />}
        <div className="rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{t("emptyTitle")}</h1>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">{t("emptyBody")}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/scanner" className={buttonVariants()}>
              <Inbox /> {t("scanMyEmail")}
            </Link>
            <Link href="/subscriptions/new" className={buttonVariants({ variant: "outline" })}>
              {t("addSubscription")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {welcome && <WelcomeBanner />}
      {!org.onboarded && isAdmin && !welcome && (
        <Link
          href="/onboarding"
          className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-sm transition-colors hover:bg-muted"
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

      <ShockNumber monthly={o.monthly} annual={o.annual} mom={o.mom} currency={o.currency} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          href="/subscriptions"
          icon={<CreditCard className="size-4" />}
          value={String(o.activeCount)}
          label={t("activeSubscriptions")}
        />
        <Link href={o.health ? "/health" : "/settings/billing"} className="group">
          <Card className="h-full transition-shadow group-hover:shadow-md">
            <CardContent className="flex items-center gap-4">
              {o.health ? (
                <>
                  <HealthScoreRing score={o.health.score} grade={o.health.grade} tone={o.health.tone} size={64} />
                  <div>
                    <p className="text-sm font-medium">{t("healthScore")}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.health.issues === 0 ? t("healthNothing") : t("healthIssues", { count: o.health.issues })}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Lock className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{t("healthScore")}</p>
                    <p className="text-xs text-muted-foreground">{t("healthLocked")}</p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </Link>
        <StatCard
          href="/subscriptions"
          icon={<CalendarClock className="size-4" />}
          value={String(o.renewals7)}
          label={t("renewals7")}
          warn={o.renewals7 > 0}
        />
      </div>

      {/* One-off and running costs: shown apart, so the SaaS run-rate above stays a run-rate. */}
      <Link href="/expenses" className="group block">
        <Card className="transition-shadow group-hover:shadow-md">
          <CardContent className="flex flex-wrap items-center gap-4">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Receipt className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t("otherExpenses")}</p>
              <p className="text-xs text-muted-foreground">
                {expenses.total === 0
                  ? t("otherExpensesEmpty")
                  : [
                      t("otherExpensesToPay", { amount: f.money(expenses.toPay, expenses.currency) }),
                      expenses.overdue.count > 0 ? t("otherExpensesOverdue", { count: expenses.overdue.count }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </p>
            </div>
            {expenses.total > 0 ? (
              <p className="num text-2xl font-semibold tracking-tight">{f.money(expenses.thisMonth, expenses.currency)}</p>
            ) : (
              <span className="inline-flex items-center gap-1 text-sm text-primary">
                {t("otherExpensesLink")} <ArrowRight className="size-4" />
              </span>
            )}
          </CardContent>
        </Card>
      </Link>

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

function StatCard({
  href,
  icon,
  value,
  label,
  warn,
}: {
  href: string;
  icon: React.ReactNode;
  value: string;
  label: string;
  warn?: boolean;
}) {
  return (
    <Link href={href} className="group">
      <Card className="h-full transition-shadow group-hover:shadow-md">
        <CardContent>
          <span
            className={
              warn
                ? "inline-flex size-8 items-center justify-center rounded-lg bg-warning/15 text-warning"
                : "inline-flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground"
            }
          >
            {icon}
          </span>
          <p className="num mt-3 text-3xl font-semibold">{value}</p>
          <p className="text-sm text-muted-foreground">{label}</p>
        </CardContent>
      </Card>
    </Link>
  );
}
