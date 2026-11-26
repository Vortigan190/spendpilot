"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, CheckCircle2, ExternalLink, LogIn, Pencil, Scissors } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { CYCLE_LABEL, CYCLE_SHORT, formatDate, formatMoney, relativeDays } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { SubscriptionInvoices } from "@/components/invoices/subscription-invoices";
import { useTRPC } from "@/trpc/client";
import { StatusBadge } from "./status-badge";
import { SubscriptionForm } from "./subscription-form";
import { SubscriptionLogo } from "./subscription-logo";

const ACTION_LABEL: Record<string, string> = {
  "subscription.created": "added it",
  "subscription.updated": "edited it",
  "subscription.reviewed": "marked it reviewed",
  "subscription.confirmed": "confirmed the scanner result",
  "subscription.bulk.assignOwner": "changed the owner",
  "subscription.bulk.categorize": "changed the category",
  "subscription.bulk.markReviewed": "marked it reviewed",
};

export function SubscriptionDetail({ id }: { id: string }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { canEdit } = useOrganization();
  const [editing, setEditing] = useState(false);
  const detail = useQuery(trpc.subscription.byId.queryOptions({ id }));

  const refresh = () => queryClient.invalidateQueries(trpc.subscription.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);

  const update = useMutation(
    trpc.subscription.update.mutationOptions({
      onSuccess: () => {
        toast.success("Saved");
        setEditing(false);
        refresh();
      },
      onError,
    }),
  );
  const review = useMutation(
    trpc.subscription.markReviewed.mutationOptions({
      onSuccess: () => {
        toast.success("Marked as reviewed");
        refresh();
      },
      onError,
    }),
  );
  const archive = useMutation(
    trpc.subscription.archive.mutationOptions({
      onSuccess: () => {
        toast.success("Archived");
        refresh();
        router.push("/subscriptions");
      },
      onError,
    }),
  );

  if (detail.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (detail.error || !detail.data) {
    return (
      <div className="rounded-xl border border-dashed px-6 py-16 text-center">
        <p className="font-medium">This subscription doesn&apos;t exist or was archived.</p>
        <Link href="/subscriptions" className="mt-3 inline-block text-sm text-primary hover:underline">
          Back to subscriptions
        </Link>
      </div>
    );
  }

  const { subscription: s, priceHistory, activity, reviewedRecently } = detail.data;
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
        <ArrowLeft className="size-4" /> Subscriptions
      </Link>

      <div className="flex flex-wrap items-start gap-4">
        <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} className="size-14 rounded-xl [&_img]:size-8" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{s.name}</h1>
            <StatusBadge status={s.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="num font-medium text-foreground">{formatMoney(s.amount, s.currency, { cents: true })}</span>
            {CYCLE_SHORT[s.billingCycle]}
            {s.billingCycle !== "MONTHLY" && s.monthlyCost > 0 && (
              <> · <span className="num">{formatMoney(s.monthlyCost, s.currency, { cents: true })}</span>/mo</>
            )}
            {s.categoryName && <> · {s.categoryName}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.cancellationUrl && (
            <a href={s.cancellationUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
              <Scissors /> Cancel at vendor <ExternalLink className="size-3" />
            </a>
          )}
          {s.loginUrl && (
            <a href={s.loginUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
              <LogIn /> Log in
            </a>
          )}
          {canEdit && !editing && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <Card>
          <CardContent className="pt-2">
            <SubscriptionForm
              initial={s}
              submitLabel="Save changes"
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
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                <Fact label="Next renewal">
                  {s.nextRenewalDate ? (
                    <>
                      {formatDate(s.nextRenewalDate, true)}{" "}
                      <span className="text-muted-foreground">({relativeDays(s.nextRenewalDate)})</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Not set</span>
                  )}
                </Fact>
                <Fact label="Billing cycle">{CYCLE_LABEL[s.billingCycle]}</Fact>
                <Fact label="Owner">{s.ownerName ?? <span className="text-warning">No owner</span>}</Fact>
                <Fact label="Last payment">{formatDate(s.lastPaymentDate, true)}</Fact>
                <Fact label="Seats">
                  {s.seats != null ? (
                    <span className="num">
                      {s.seatsUsed ?? "?"} / {s.seats} used
                      {s.seatsUsed != null && s.seats > s.seatsUsed && (
                        <span className="ml-1 text-warning">({s.seats - s.seatsUsed} idle)</span>
                      )}
                    </span>
                  ) : (
                    "—"
                  )}
                </Fact>
                <Fact label="Account email">{s.accountEmail ?? "—"}</Fact>
                <Fact label="Found by">
                  {s.source === "EMAIL_SCAN" ? `Email scanner (${Math.round((s.confidence ?? 0) * 100)}% sure)` : "Added by hand"}
                </Fact>
                <Fact label="Website">
                  {s.website ? (
                    <a href={s.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      {s.website.replace(/^https?:\/\//, "")}
                    </a>
                  ) : (
                    "—"
                  )}
                </Fact>
                {s.tags.length > 0 && (
                  <Fact label="Tags">
                    <span className="flex flex-wrap gap-1">
                      {s.tags.map((t) => (
                        <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-xs">{t}</span>
                      ))}
                    </span>
                  </Fact>
                )}
                {s.notes && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">Notes</dt>
                    <dd className="mt-1 whitespace-pre-wrap">{s.notes}</dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Review</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {reviewedRecently ? (
                  <p className="flex items-center gap-2 text-success">
                    <CheckCircle2 className="size-4" /> Reviewed {relativeDays(s.reviewedAt)}
                  </p>
                ) : (
                  <p className="text-muted-foreground">Not reviewed in the last 60 days. Keep, downgrade, or cancel?</p>
                )}
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ id: s.id })}>
                      <CheckCircle2 /> Mark reviewed
                    </Button>
                    <Button size="sm" variant="destructive" disabled={archive.isPending} onClick={() => archive.mutate({ id: s.id })}>
                      <Archive /> Archive
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Price history</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {lastChange && (
                  <p className={cn("mb-3", lastChange.ratio > 0 ? "text-danger" : "text-success")}>
                    {lastChange.ratio > 0 ? "Went up" : "Went down"}{" "}
                    <span className="num">{Math.abs(Math.round(lastChange.ratio * 100))}%</span> {relativeDays(lastChange.at)}:{" "}
                    <span className="num">
                      {formatMoney(lastChange.from, s.currency, { cents: true })} →{" "}
                      {formatMoney(lastChange.to, s.currency, { cents: true })}
                    </span>
                  </p>
                )}
                {priceChange !== null && (
                  <p className={cn("mb-3 text-xs", priceChange > 0 ? "text-danger" : "text-success")}>
                    {priceChange > 0 ? "Up" : "Down"} <span className="num">{Math.abs(Math.round(priceChange * 100))}%</span> since
                    first tracked
                  </p>
                )}
                <ul className="space-y-1.5">
                  {priceHistory.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="truncate text-muted-foreground">
                        {formatDate(p.detectedAt, true)}
                        {p.source === "email" && " · from a receipt"}
                      </span>
                      <span className="num">{formatMoney(p.amount, p.currency, { cents: true })}{CYCLE_SHORT[p.billingCycle]}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <SubscriptionInvoices subscriptionId={s.id} canEdit={canEdit} />

            {activity.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Activity</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    {activity.map((a) => (
                      <li key={a.id}>
                        <span className="font-medium">{a.who}</span>{" "}
                        <span className="text-muted-foreground">{ACTION_LABEL[a.action] ?? a.action} · {relativeDays(a.at)}</span>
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
