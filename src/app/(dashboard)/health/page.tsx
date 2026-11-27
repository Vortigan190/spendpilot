import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { HealthScoreRing, TONE_COLOR } from "@/components/health/health-score-ring";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getFormat } from "@/i18n/server";
import { dominantCurrency } from "@/server/services/spend";
import type { Grade, IssueKind } from "@/server/services/health-scorer";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("health"))("title") };
}

const SEVERITY = {
  critical: { icon: OctagonAlert, className: "text-danger", key: "sevCritical" },
  warning: { icon: AlertTriangle, className: "text-amber-600 dark:text-warning", key: "sevWarning" },
  info: { icon: Info, className: "text-sky-600 dark:text-sky-400", key: "sevInfo" },
} as const;

const HEADLINE: Record<Grade, string> = {
  "A+": "headlineAplus",
  A: "headlineA",
  B: "headlineB",
  C: "headlineC",
  D: "headlineD",
};

const DIMENSION: Record<string, string> = {
  ownership: "dimOwnership",
  renewals: "dimRenewals",
  duplicates: "dimDuplicates",
  trend: "dimTrend",
  completeness: "dimCompleteness",
};

/** Each issue's wording, keyed by what the scorer found. */
const ISSUE: Record<IssueKind, { title: string; fix: string }> = {
  RENEWAL_UNREVIEWED: { title: "issueRenewalTitle", fix: "issueRenewalFix" },
  DUPLICATE: { title: "issueDuplicateTitle", fix: "issueDuplicateFix" },
  NO_OWNER: { title: "issueNoOwnerTitle", fix: "issueNoOwnerFix" },
  SPEND_SPIKE: { title: "issueSpikeTitle", fix: "issueSpikeFix" },
  INCOMPLETE_DATA: { title: "issueIncompleteTitle", fix: "issueIncompleteFix" },
};

export default async function HealthPage() {
  const [report, t, tc, tg, f] = await Promise.all([
    (await api()).organization.health(),
    getTranslations("health"),
    getTranslations("common"),
    getTranslations("dupGroups"),
    getFormat(),
  ]);

  if (!report) {
    return (
      <div className="space-y-6">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <UpgradePrompt feature="healthScore" pitch={t("lockedPitch")} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>

      <Card>
        <CardContent className="flex flex-col items-center gap-6 sm:flex-row">
          <HealthScoreRing score={report.score} grade={report.grade} tone={report.tone} size={140} />
          <div className="w-full flex-1">
            <p className="text-lg font-medium">{t(HEADLINE[report.grade])}</p>
            <ul className="mt-4 space-y-3">
              {report.dimensions.map((d) => (
                <li key={d.key}>
                  <div className="flex justify-between text-sm">
                    <span>{t(DIMENSION[d.key])}</span>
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
        <div className="flex items-center gap-3 panel p-6 text-success">
          <CheckCircle2 className="size-5" /> {t("allGood")}
        </div>
      ) : (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("whatToFix")}</h2>
          {report.issues.map((issue, i) => {
            const sev = SEVERITY[issue.severity];
            const Icon = sev.icon;
            const monthly = issue.subscriptions.reduce((s, x) => s + x.monthlyCost, 0);
            const currency = dominantCurrency(issue.subscriptions);
            return (
              <Card key={`${issue.kind}-${i}`}>
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <Icon className={cn("mt-0.5 size-5 shrink-0", sev.className)} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-xs font-medium uppercase tracking-wide", sev.className)}>{t(sev.key)}</p>
                      <CardTitle className="mt-0.5">{t(ISSUE[issue.kind].title, issue.kind === "DUPLICATE" ? { ...issue.params, kind: tg(String(issue.params.kind)) } : issue.params)}</CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">{t(ISSUE[issue.kind].fix)}</p>
                    </div>
                    {monthly > 0 && (
                      <span className="num shrink-0 text-sm text-muted-foreground">
                        {f.money(monthly, currency)}
                        {tc("perMonth")}
                      </span>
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
