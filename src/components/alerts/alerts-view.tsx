"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useTranslations } from "next-intl";
import { BellOff, CalendarClock, Copy, ExternalLink, FileSignature, FileWarning, Gauge, Inbox, Mail, Send, TrendingUp, UserX, UsersRound, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { USAGE_LEVELS, type UsageLevel } from "@/types";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/router";
import { useTRPC } from "@/trpc/client";

const ICON: Record<string, LucideIcon> = {
  BUDGET_WARNING: Gauge,
  BUDGET_EXCEEDED: Gauge,
  CONTRACT_NOTICE: FileSignature,
  CONTRACT_ENDING: FileSignature,
  RENEWAL_7_DAYS: CalendarClock,
  RENEWAL_1_DAY: CalendarClock,
  DUPLICATE_DETECTED: Copy,
  NO_OWNER_ASSIGNED: UserX,
  SPEND_SPIKE: TrendingUp,
  PRICE_INCREASE: TrendingUp,
  NEW_SUBSCRIPTION_FOUND: Inbox,
  WEEKLY_DIGEST: Mail,
  UNUSED_SEATS: UsersRound,
  MISSING_INVOICE: FileWarning,
};

const TONE: Record<string, string> = {
  CRITICAL: "border-l-danger text-danger",
  WARNING: "border-l-warning text-warning",
  INFO: "border-l-primary/50 text-link",
};

type View = "open" | "all";

export function AlertsView() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations("alerts");
  const { org, canEdit } = useOrganization();
  const isAdmin = org?.me.role === "OWNER" || org?.me.role === "ADMIN";
  const [view, setView] = useState<View>("open");
  const list = useQuery(trpc.alert.list.queryOptions({ view }));

  const refresh = () => {
    queryClient.invalidateQueries(trpc.alert.pathFilter());
    router.refresh(); // updates the bell count in the header
  };
  const dismiss = useMutation(
    trpc.alert.dismiss.mutationOptions({ onSuccess: refresh, onError: (e) => toast.error(e.message) }),
  );
  const usage = useMutation(
    trpc.subscription.setUsage.mutationOptions({
      onSuccess: () => {
        toast.success(t("usageSaved"));
        queryClient.invalidateQueries(trpc.alert.pathFilter());
        queryClient.invalidateQueries(trpc.subscription.pathFilter());
      },
      onError: (e) => toast.error(e.message),
    }),
  );
  const sendNow = useMutation(
    trpc.alert.sendNow.mutationOptions({
      onSuccess: (r) => {
        if (!r.alerts) toast.info(t("nothingToSend"));
        else if (!r.configured) toast.info(t("preparedNotSent", { count: r.emails }));
        else toast.success(t("sentEmails", { emails: r.emails, alerts: r.alerts }));
        refresh();
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  const alerts = list.data?.alerts ?? [];
  const closed = alerts.filter((a) => a.status === "DISMISSED");
  const open = alerts.filter((a) => a.status !== "DISMISSED" && a.type !== "WEEKLY_DIGEST");
  const when = (a: (typeof alerts)[number]) =>
    a.subscription?.nextRenewalDate ? new Date(a.subscription.nextRenewalDate).getTime() : Infinity;
  const renewals = open.filter((a) => a.type.startsWith("RENEWAL")).sort((a, b) => when(a) - when(b));
  // One card for every tool without an owner instead of one row each.
  const unowned = open.filter((a) => a.type === "NO_OWNER_ASSIGNED");
  const attention = open.filter((a) => !a.type.startsWith("RENEWAL") && a.type !== "NO_OWNER_ASSIGNED");

  if (list.data?.locked) {
    return (
      <div className="space-y-6">
        <h1 className="page-title">{t("title")}</h1>
        <UpgradePrompt feature="renewalAlerts" pitch={t("lockedPitch")} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/alerts/preview?kind=daily" target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail /> {t("todaysEmail")} <ExternalLink className="size-3" />
          </a>
          <a href="/api/alerts/preview?kind=weekly" target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail /> {t("weeklyDigest")} <ExternalLink className="size-3" />
          </a>
          {isAdmin && (
            <Button size="sm" disabled={sendNow.isPending} onClick={() => sendNow.mutate()}>
              <Send /> {t("sendToday")}
            </Button>
          )}
        </div>
      </div>

      {list.data && !list.data.emailConfigured && (
        <p className="rounded-2xl border border-line bg-butter px-4 py-3 text-sm text-ink">
          {t("emailNotSetUp")}
        </p>
      )}

      <div role="group" aria-label={t("show")} className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
        {(["open", "all"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={cn(
              "rounded-md px-3 py-1 text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              view === v && "bg-muted font-medium text-foreground",
            )}
          >
            {v === "open" ? t("viewOpen") : t("viewAll")}
          </button>
        ))}
      </div>

      {list.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : open.length === 0 && view === "open" ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
          <BellOff className="size-6 text-muted-foreground" />
          <p className="mt-3 font-medium">{t("emptyTitle")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("emptyBody")}</p>
        </div>
      ) : (
        <>
          <AlertGroup title={t("groupRenewing")} items={renewals} canEdit={canEdit} onDismiss={(id) => dismiss.mutate({ id })} onUsage={(id, level) => usage.mutate({ id, level })} />
          <AlertGroup title={t("groupAttention")} items={attention} canEdit={canEdit} onDismiss={(id) => dismiss.mutate({ id })} onUsage={(id, level) => usage.mutate({ id, level })} />
          <UnownedCard items={unowned} />
          {view === "all" && <AlertGroup title={t("groupClosed")} items={closed} canEdit={false} onDismiss={() => {}} onUsage={() => {}} />}
        </>
      )}
    </div>
  );
}

type AlertItem = inferRouterOutputs<AppRouter>["alert"]["list"]["alerts"][number];

/** Resolves on its own as owners get assigned, so there's nothing to dismiss here. */
function UnownedCard({ items }: { items: AlertItem[] }) {
  const t = useTranslations("alerts");
  if (!items.length) return null;
  return (
    <section aria-label={t("unownedAria")} className="flex gap-3 rounded-2xl border border-l-4 border-l-primary/50 bg-card p-4">
      <UserX className="mt-0.5 size-4 shrink-0 text-link" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t("unownedTitle", { count: items.length })}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("unownedBody")}</p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {items.map((a) =>
            a.subscription ? (
              <li key={a.id}>
                <Link
                  href={`/subscriptions/${a.subscription.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md border py-0.5 pr-2 pl-0.5 text-xs hover:border-line"
                >
                  <SubscriptionLogo name={a.subscription.name} logoUrl={a.subscription.logoUrl} className="size-5 rounded [&_img]:size-3.5" />
                  {a.subscription.name}
                </Link>
              </li>
            ) : null,
          )}
        </ul>
        <Link href="/subscriptions" className="mt-3 inline-block text-sm font-medium text-link hover:underline">
          {t("assignInList")}
        </Link>
      </div>
    </section>
  );
}

function AlertGroup({
  title,
  items,
  canEdit,
  onDismiss,
  onUsage,
}: {
  title: string;
  items: AlertItem[];
  canEdit: boolean;
  onUsage: (subscriptionId: string, level: UsageLevel) => void;
  onDismiss: (id: string) => void;
}) {
  const t = useTranslations("alerts");
  const f = useFormat();
  if (!items.length) return null;
  return (
    <section className="space-y-2" aria-label={title}>
      <h2 className="text-sm font-semibold">
        {title} <span className="font-normal text-muted-foreground">({items.length})</span>
      </h2>
      <ul className="space-y-2">
        {items.map((a) => {
          const Icon = ICON[a.type] ?? CalendarClock;
          const closed = a.status === "DISMISSED";
          return (
            <li
              key={a.id}
              className={cn(
                "flex gap-3 rounded-2xl border border-l-4 bg-card p-4",
                TONE[a.severity],
                closed && "border-l-border opacity-70",
              )}
            >
              <Icon className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1 text-foreground">
                <p className="font-medium">{a.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{a.message}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {a.subscription && (
                    <Link
                      href={`/subscriptions/${a.subscription.id}`}
                      className="inline-flex items-center gap-1.5 rounded-md border py-0.5 pr-2 pl-0.5 text-foreground hover:border-line"
                    >
                      <SubscriptionLogo name={a.subscription.name} logoUrl={a.subscription.logoUrl} className="size-5 rounded [&_img]:size-3.5" />
                      {a.subscription.name}
                    </Link>
                  )}
                  {a.type === "USAGE_CHECK" && !closed && a.subscription && canEdit && (
                    <span className="flex flex-wrap gap-1.5">
                      {USAGE_LEVELS.map((level) => (
                        <Button key={level} size="xs" variant="outline" onClick={() => onUsage(a.subscription!.id, level)}>
                          {t(`usage_${level}`)}
                        </Button>
                      ))}
                    </span>
                  )}
                  {a.type === "NEW_SUBSCRIPTION_FOUND" && !closed && (
                    <Link href="/scanner" className="text-link hover:underline">
                      {t("reviewInScanner")}
                    </Link>
                  )}
                  <span>{t("since", { date: f.day(a.createdAt) })}</span>
                  {a.sentAt && <span>· {t("emailed", { when: f.relativeDays(a.sentAt) })}</span>}
                  {closed && (
                    <span>
                      ·{" "}
                      {a.dismissedBy === "system"
                        ? t("resolvedItself", { when: f.relativeDays(a.dismissedAt) })
                        : t("dismissedBy", { who: a.dismissedBy ?? "", when: f.relativeDays(a.dismissedAt) })}
                    </span>
                  )}
                </div>
              </div>
              {canEdit && !closed && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("dismissOne", { title: a.title })}
                  title={t("dismiss")}
                  onClick={() => onDismiss(a.id)}
                  className="text-muted-foreground"
                >
                  <X />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
