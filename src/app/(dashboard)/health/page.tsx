import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { HealthScoreRing, TONE_COLOR } from "@/components/health/health-score-ring";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/server";

export const metadata: Metadata = { title: "Health score" };

const SEVERITY = {
  critical: { icon: OctagonAlert, className: "text-danger", label: "Fix now" },
  warning: { icon: AlertTriangle, className: "text-amber-600 dark:text-warning", label: "Needs attention" },
  info: { icon: Info, className: "text-sky-600 dark:text-sky-400", label: "Nice to fix" },
} as const;

export default async function HealthPage() {
  const report = await (await api()).organization.health();

  if (!report) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Health score</h1>
        <UpgradePrompt
          feature="healthScore"
          pitch="A 0-100 score for your stack: tools that do the same job, subscriptions nobody owns, renewals nobody looked at, and spend that jumped."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Health score</h1>

      <Card>
        <CardContent className="flex flex-col items-center gap-6 sm:flex-row">
          <HealthScoreRing score={report.score} grade={report.grade} tone={report.tone} size={140} />
          <div className="w-full flex-1">
            <p className="text-lg font-medium">{report.headline}</p>
            <ul className="mt-4 space-y-3">
              {report.dimensions.map((d) => (
                <li key={d.key}>
                  <div className="flex justify-between text-sm">
                    <span>{d.label}</span>
                    <span className="num text-muted-foreground">
                      {d.score}/{d.max}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(d.score / d.max) * 100}%`,
                        background: d.score === d.max ? TONE_COLOR.green : d.score === 0 ? TONE_COLOR.red : TONE_COLOR.yellow,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {report.issues.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-6 text-success">
          <CheckCircle2 className="size-5" /> Nothing to fix. Check back after the next renewal cycle.
        </div>
      ) : (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">What to fix</h2>
          {report.issues.map((issue, i) => {
            const sev = SEVERITY[issue.severity];
            const Icon = sev.icon;
            const monthly = issue.subscriptions.reduce((s, x) => s + x.monthlyCost, 0);
            return (
              <Card key={`${issue.kind}-${i}`}>
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <Icon className={cn("mt-0.5 size-5 shrink-0", sev.className)} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-xs font-medium uppercase tracking-wide", sev.className)}>{sev.label}</p>
                      <CardTitle className="mt-0.5">{issue.title}</CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">{issue.suggestion}</p>
                    </div>
                    {monthly > 0 && (
                      <span className="num shrink-0 text-sm text-muted-foreground">{formatMoney(monthly)}/mo</span>
                    )}
                  </div>
                </CardHeader>
                {issue.subscriptions.length > 0 && (
                  <CardContent>
                    <ul className="flex flex-wrap gap-2">
                      {issue.subscriptions.map((s) => (
                        <li key={s.id}>
                          <Link
                            href={`/subscriptions/${s.id}`}
                            className="flex items-center gap-2 rounded-lg border py-1 pr-3 pl-1 text-sm hover:border-primary/40 hover:bg-accent"
                          >
                            <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} className="size-6 rounded-md [&_img]:size-4" />
                            {s.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
}
