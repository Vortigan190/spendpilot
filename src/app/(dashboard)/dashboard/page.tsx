import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, CreditCard, Inbox, Lock } from "lucide-react";
import { CategoryBreakdown } from "@/components/dashboard/category-breakdown";
import { WelcomeBanner } from "@/components/dashboard/welcome";
import { buttonVariants } from "@/components/ui/button";
import { ShockNumber } from "@/components/dashboard/shock-number";
import { SpendChart } from "@/components/dashboard/spend-chart";
import { HealthScoreRing } from "@/components/health/health-score-ring";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatMoney, relativeDays } from "@/lib/formatters";
import { api } from "@/trpc/server";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { welcome } = await searchParams;
  const caller = await api();
  const [o, org] = await Promise.all([caller.organization.overview(), caller.organization.current()]);
  const isAdmin = org.me.role === "OWNER" || org.me.role === "ADMIN";

  // Brand-new workspace: nothing to chart yet, so point at the two ways in.
  if (o.activeCount === 0 && o.pendingCount === 0) {
    return (
      <div className="space-y-6">
        {welcome && <WelcomeBanner />}
        <div className="rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">No subscriptions yet</h1>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Your total shows up here once SpendPilot knows what you pay for. Scan your inbox, or add the first one by hand.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/scanner" className={buttonVariants()}>
              <Inbox /> Scan my email
            </Link>
            <Link href="/subscriptions/new" className={buttonVariants({ variant: "outline" })}>
              Add a subscription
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
            <strong>Finish setting up:</strong> scan your inbox and invite your team.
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
          <span className="flex-1">
            The scanner found <strong>{o.pendingCount}</strong> subscription{o.pendingCount === 1 ? "" : "s"} waiting for you to confirm.
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      <ShockNumber monthly={o.monthly} annual={o.annual} mom={o.mom} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          href="/subscriptions"
          icon={<CreditCard className="size-4" />}
          value={String(o.activeCount)}
          label="Active subscriptions"
        />
        <Link href={o.health ? "/health" : "/settings/billing"} className="group">
          <Card className="h-full transition-shadow group-hover:shadow-md">
            <CardContent className="flex items-center gap-4">
              {o.health ? (
                <>
                  <HealthScoreRing score={o.health.score} grade={o.health.grade} tone={o.health.tone} size={64} />
                  <div>
                    <p className="text-sm font-medium">Health score</p>
                    <p className="text-xs text-muted-foreground">
                      {o.health.issues === 0 ? "Nothing to fix" : `${o.health.issues} things to fix`}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Lock className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Health score</p>
                    <p className="text-xs text-muted-foreground">On Starter and Pro</p>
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
          label="Renewals in the next 7 days"
          warn={o.renewals7 > 0}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly spend trend</CardTitle>
        </CardHeader>
        <CardContent>
          <SpendChart data={o.series} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>By category</CardTitle>
          </CardHeader>
          <CardContent>
            <CategoryBreakdown data={o.categories} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming renewals</CardTitle>
          </CardHeader>
          <CardContent>
            {o.upcoming.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Nothing renews in the next 30 days.</p>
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
                          {formatDate(s.nextRenewalDate)} · {relativeDays(s.nextRenewalDate)}
                        </span>
                      </span>
                      <span className="num text-sm font-medium">{formatMoney(s.amount, s.currency, { cents: true })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/subscriptions"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              View all <ArrowRight className="size-3.5" />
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
