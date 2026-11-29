"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, CheckCircle2, ExternalLink, LogIn, Pencil, Scissors } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { idleSeats } from "@/server/services/seats";
import { SubscriptionInvoices } from "@/components/invoices/subscription-invoices";
import { useTRPC } from "@/trpc/client";
import { StatusBadge } from "./status-badge";
import { SubscriptionForm } from "./subscription-form";
import { SubscriptionLogo } from "./subscription-logo";

export function SubscriptionDetail({ id }: { id: string }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations("detail");
  const tcy = useTranslations("cycle");
  const tcs = useTranslations("cycleShort");
  const tc = useTranslations("common");
  const ta = useTranslations("activity");
  const f = useFormat();
  const { canEdit } = useOrganization();
  const [editing, setEditing] = useState(false);
  const detail = useQuery(trpc.subscription.byId.queryOptions({ id }));

  const refresh = () => queryClient.invalidateQueries(trpc.subscription.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);

  const update = useMutation(
    trpc.subscription.update.mutationOptions({
      onSuccess: () => {
        toast.success(t("saved"));
        setEditing(false);
        refresh();
      },
      onError,
    }),
  );
  const review = useMutation(
    trpc.subscription.markReviewed.mutationOptions({
      onSuccess: () => {
        toast.success(t("markedReviewed"));
        refresh();
      },
      onError,
    }),
  );
  const archive = useMutation(
    trpc.subscription.archive.mutationOptions({
      onSuccess: () => {
        toast.success(t("archived"));
        refresh();
        router.push("/subscriptions");
      },
      onError,
    }),
  );

  if (detail.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }
  if (detail.error || !detail.data) {
    return (
      <div className="rounded-2xl border border-dashed px-6 py-16 text-center">
        <p className="font-medium">{t("gone")}</p>
        <Link href="/subscriptions" className="mt-3 inline-block text-sm text-link hover:underline">
          {t("backLink")}
        </Link>
      </div>
    );
  }

  const { subscription: s, priceHistory, activity, reviewedRecently } = detail.data;
  /** What one history entry costs a year, for the yearly impact of each move. */
  const yearly = (amount: number, cycle: string) =>
    amount * ({ MONTHLY: 12, QUARTERLY: 4, SEMI_ANNUAL: 2, ANNUAL: 1 }[cycle] ?? 0);
  const first = priceHistory[0];
  const priceChange = first && first.amount > 0 && first.amount !== s.amount ? (s.amount - first.amount) / first.amount : null;
  // The most recent move, which is what people ask about ("did it go up?").
  const [prev, last] = priceHistory.slice(-2);
  const lastChange =
    prev && last && prev.amount > 0 && last.amount !== prev.amount
      ? { from: prev.amount, to: last.amount, at: last.detectedAt, ratio: (last.amount - prev.amount) / prev.amount }
      : null;

  return (
    <div className="space-y-6">
      <Link href="/subscriptions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("back")}
      </Link>

      <div className="flex flex-wrap items-start gap-4">
        <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} className="size-14 rounded-2xl [&_img]:size-8" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-title">{s.name}</h1>
            <StatusBadge status={s.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="num font-medium text-foreground">{f.money(s.amount, s.currency, { cents: true })}</span>
            {tcs(s.billingCycle)}
            {s.billingCycle !== "MONTHLY" && s.monthlyCost > 0 && (
              <>
                {" · "}
                <span className="num">{f.money(s.monthlyCost, s.currency, { cents: true })}</span>
                {tc("perMonth")}
              </>
            )}
            {s.categoryName && <> · {s.categoryName}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.cancellationUrl && (
            <a href={s.cancellationUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
              <Scissors /> {t("cancelAtVendor")} <ExternalLink className="size-3" />
            </a>
          )}
          {s.loginUrl && (
            <a href={s.loginUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
              <LogIn /> {t("logIn")}
            </a>
          )}
          {canEdit && !editing && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> {tc("edit")}
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <Card>
          <CardContent className="pt-2">
            <SubscriptionForm
              initial={s}
              submitLabel={t("saveChanges")}
              pending={update.isPending}
              onSubmit={(data) => update.mutate({ id: s.id, data })}
              onCancel={() => setEditing(false)}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t("details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                <Fact label={t("nextRenewal")}>
                  {s.nextRenewalDate ? (
                    <>
                      {f.day(s.nextRenewalDate, true)}{" "}
                      <span className="text-muted-foreground">({f.relativeDays(s.nextRenewalDate)})</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t("notSet")}</span>
                  )}
                </Fact>
                <Fact label={t("billingCycle")}>{tcy(s.billingCycle)}</Fact>
                <Fact label={t("owner")}>{s.ownerName ?? <span className="text-warning">{t("noOwner")}</span>}</Fact>
                <Fact label={t("lastPayment")}>{f.day(s.lastPaymentDate, true)}</Fact>
                <Fact label={t("seats")}>
                  {s.seats != null ? (
                    <span className="num">
                      {t("seatsUsed", { used: s.seatsUsed ?? "?", total: s.seats })}
                      {s.seatsUsed != null && s.seats > s.seatsUsed && (
                        <span className="ml-1 text-warning">{t("seatsIdle", { count: s.seats - s.seatsUsed })}</span>
                      )}
                      {(() => {
                        const idle = idleSeats(s);
                        return idle ? (
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {t("seatsIdleCost", { amount: f.money(idle.yearly, s.currency) })}
                          </span>
                        ) : null;
                      })()}
                    </span>
                  ) : (
                    "—"
                  )}
                </Fact>
                <Fact label={t("accountEmail")}>{s.accountEmail ?? "—"}</Fact>
                <Fact label={t("usageFact")}>
                  {s.usageLevel ? (
                    <span className={cn(s.usageLevel === "NONE" && "font-medium text-danger", s.usageLevel === "LOW" && "text-warning")}>
                      {t(`usage_${s.usageLevel}`)}
                      {s.usageCheckedAt && (
                        <span className="ml-1 text-xs font-normal text-muted-foreground">({t("usageAsked", { when: f.relativeDays(s.usageCheckedAt) })})</span>
                      )}
                    </span>
                  ) : (
                    "—"
                  )}
                </Fact>
                <Fact label={t("cancelCard")}>
                  {s.nextRenewalDate ? (
                    <span className="block">
                      <span className={cn("block", s.noticeDays > 0 && "font-medium")}>
                        {t("cancelDeadlineLabel")}{" "}
                        {f.day(new Date(new Date(s.nextRenewalDate).getTime() - s.noticeDays * 86_400_000), true)}
                        {s.noticeDays > 0 && ` (${t("noticeDays")}: ${s.noticeDays})`}
                      </span>
                      {s.noticeDays === 0 && <span className="block text-xs text-muted-foreground">{t("cancelNoNotice")}</span>}
                      {s.cancelMethod && <span className="block text-xs text-muted-foreground">{t(`cancel_${s.cancelMethod}`)}</span>}
                      <Link
                        href={`/assistant?q=${encodeURIComponent(t("cancelLetterQuestion", { name: s.name }))}`}
                        className="mt-1 inline-block text-xs text-link underline-offset-4 hover:underline"
                      >
                        {t("cancelLetter")}
                      </Link>
                    </span>
                  ) : (
                    "—"
                  )}
                </Fact>
                <Fact label={t("foundBy")}>
                  {s.source === "EMAIL_SCAN"
                    ? t("foundByScanner", { percent: Math.round((s.confidence ?? 0) * 100) })
                    : s.source === "BANK_STATEMENT"
                      ? t("foundByStatement")
                      : t("foundByHand")}
                </Fact>
                <Fact label={t("website")}>
                  {s.website ? (
                    <a href={s.website} target="_blank" rel="noopener noreferrer" className="text-link hover:underline">
                      {s.website.replace(/^https?:\/\//, "")}
                    </a>
                  ) : (
                    "—"
                  )}
                </Fact>
                {s.tags.length > 0 && (
                  <Fact label={t("tags")}>
                    <span className="flex flex-wrap gap-1">
                      {s.tags.map((t) => (
                        <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-xs">{t}</span>
                      ))}
                    </span>
                  </Fact>
                )}
                {s.notes && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">{t("notes")}</dt>
                    <dd className="mt-1 whitespace-pre-wrap">{s.notes}</dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>{t("review")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {reviewedRecently ? (
                  <p className="flex items-center gap-2 text-success">
                    <CheckCircle2 className="size-4" /> {t("reviewedAgo", { when: f.relativeDays(s.reviewedAt) })}
                  </p>
                ) : (
                  <p className="text-muted-foreground">{t("notReviewed")}</p>
                )}
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ id: s.id })}>
                      <CheckCircle2 /> {t("markReviewed")}
                    </Button>
                    <Button size="sm" variant="destructive" disabled={archive.isPending} onClick={() => archive.mutate({ id: s.id })}>
                      <Archive /> {t("archive")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("priceHistory")}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {lastChange && (
                  <p className={cn("mb-3", lastChange.ratio > 0 ? "text-danger" : "text-success")}>
                    {lastChange.ratio > 0 ? t("wentUp") : t("wentDown")}{" "}
                    <span className="num">{Math.abs(Math.round(lastChange.ratio * 100))}%</span>{" "}
                    {f.relativeDays(lastChange.at)}:{" "}
                    <span className="num">
                      {f.money(lastChange.from, s.currency, { cents: true })} →{" "}
                      {f.money(lastChange.to, s.currency, { cents: true })}
                    </span>
                  </p>
                )}
                {priceChange !== null && (
                  <p className={cn("mb-3 text-xs", priceChange > 0 ? "text-danger" : "text-success")}>
                    {priceChange > 0
                      ? t("sinceFirstUp", { percent: Math.abs(Math.round(priceChange * 100)) })
                      : t("sinceFirstDown", { percent: Math.abs(Math.round(priceChange * 100)) })}
                  </p>
                )}
                <ul className="space-y-1.5">
                  {priceHistory.map((p, i) => {
                    // Each move against the entry before it: how much, and what that is a year.
                    const before = priceHistory[i - 1];
                    const impact = before && before.amount > 0 ? yearly(p.amount, p.billingCycle) - yearly(before.amount, before.billingCycle) : 0;
                    const ratio = before && before.amount > 0 && p.amount !== before.amount ? (p.amount - before.amount) / before.amount : null;
                    return (
                      <li key={p.id} className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                        <span className="truncate text-muted-foreground">
                          {f.day(p.detectedAt, true)}
                          {p.source === "email" && ` · ${t("fromReceipt")}`}
                          {p.source === "statement" && ` · ${t("fromStatement")}`}
                          {p.source === "manual" && ` · ${t("fromManual")}`}
                        </span>
                        <span className="num text-right">
                          {f.money(p.amount, p.currency, { cents: true })}
                          {tcs(p.billingCycle)}
                          {ratio !== null && Math.round(Math.abs(ratio) * 100) > 0 && (
                            <span className={cn("ml-1.5 text-xs", ratio > 0 ? "text-danger" : "text-success")}>
                              {ratio > 0 ? "+" : "−"}
                              {Math.abs(Math.round(ratio * 100))}%
                              {impact !== 0 && ` (${t("yearlyImpact", { amount: f.money(Math.abs(impact), p.currency) })} ${impact > 0 ? t("moreAYear") : t("lessAYear")})`}
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>

            <SubscriptionInvoices subscriptionId={s.id} canEdit={canEdit} />

            {activity.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t("activity")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    {activity.map((a) => (
                      <li key={a.id}>
                        <span className="font-medium">{a.who}</span>{" "}
                        <span className="text-muted-foreground">
                          {ta.has(a.action.replaceAll(".", "_")) ? ta(a.action.replaceAll(".", "_")) : a.action} ·{" "}
                          {f.relativeDays(a.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
