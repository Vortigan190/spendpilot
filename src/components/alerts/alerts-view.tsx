"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import {
  BellOff,
  CalendarClock,
  Copy,
  ExternalLink,
  Inbox,
  type LucideIcon,
  Mail,
  Send,
  TrendingUp,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { formatDate, relativeDays } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/router";
import { useTRPC } from "@/trpc/client";

const ICON: Record<string, LucideIcon> = {
  RENEWAL_7_DAYS: CalendarClock,
  RENEWAL_1_DAY: CalendarClock,
  DUPLICATE_DETECTED: Copy,
  NO_OWNER_ASSIGNED: UserX,
  SPEND_SPIKE: TrendingUp,
  PRICE_INCREASE: TrendingUp,
  NEW_SUBSCRIPTION_FOUND: Inbox,
  WEEKLY_DIGEST: Mail,
};

const TONE: Record<string, string> = {
  CRITICAL: "border-l-danger text-danger",
  WARNING: "border-l-warning text-amber-600 dark:text-warning",
  INFO: "border-l-primary/50 text-primary",
};

type View = "open" | "all";

export function AlertsView() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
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
  const sendNow = useMutation(
    trpc.alert.sendNow.mutationOptions({
      onSuccess: (r) => {
        if (!r.alerts) toast.info("Nothing to send: no new renewal or scanner alerts.");
        else if (!r.configured)
          toast.info(`${r.emails} email${r.emails === 1 ? "" : "s"} prepared, not sent: email isn't set up yet. Open the preview to see yours.`);
        else toast.success(`Sent ${r.emails} email${r.emails === 1 ? "" : "s"} covering ${r.alerts} alerts.`);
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
        <h1 className="text-2xl font-semibold">Alerts</h1>
        <UpgradePrompt
          feature="renewalAlerts"
          pitch="An email 7 days and 1 day before each renewal, a Monday digest, and alerts for duplicate tools and subscriptions nobody owns."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Alerts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Renewals coming up and things worth fixing. Renewals are emailed 7 days and 1 day ahead, at most one email a day.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/alerts/preview?kind=daily" target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail /> Today&apos;s email <ExternalLink className="size-3" />
          </a>
          <a href="/api/alerts/preview?kind=weekly" target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Mail /> Weekly digest <ExternalLink className="size-3" />
          </a>
          {isAdmin && (
            <Button size="sm" disabled={sendNow.isPending} onClick={() => sendNow.mutate()}>
              <Send /> Send today&apos;s emails
            </Button>
          )}
        </div>
      </div>

      {list.data && !list.data.emailConfigured && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          Email isn&apos;t set up yet: alerts are prepared and previewed here, not delivered.
        </p>
      )}

      <div role="group" aria-label="Show" className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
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
            {v === "open" ? "Open" : "All, including closed"}
          </button>
        ))}
      </div>

      {list.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : open.length === 0 && view === "open" ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-16 text-center">
          <BellOff className="size-6 text-muted-foreground" />
          <p className="mt-3 font-medium">Nothing needs you right now</p>
          <p className="mt-1 text-sm text-muted-foreground">Renewals show up here a week before they charge.</p>
        </div>
      ) : (
        <>
          <AlertGroup title="Renewing soon" items={renewals} canEdit={canEdit} onDismiss={(id) => dismiss.mutate({ id })} />
          <AlertGroup title="Worth fixing" items={attention} canEdit={canEdit} onDismiss={(id) => dismiss.mutate({ id })} />
          <UnownedCard items={unowned} />
          {view === "all" && <AlertGroup title="Closed" items={closed} canEdit={false} onDismiss={() => {}} />}
        </>
      )}
    </div>
  );
}

type AlertItem = inferRouterOutputs<AppRouter>["alert"]["list"]["alerts"][number];

/** Resolves on its own as owners get assigned, so there's nothing to dismiss here. */
function UnownedCard({ items }: { items: AlertItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Subscriptions without an owner" className="flex gap-3 rounded-xl border border-l-4 border-l-primary/50 bg-card p-4">
      <UserX className="mt-0.5 size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {items.length} subscription{items.length === 1 ? " has" : "s have"} no owner
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Give each one an owner, so someone can answer: do we still need it, and who can cancel it?
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {items.map((a) =>
            a.subscription ? (
              <li key={a.id}>
                <Link
                  href={`/subscriptions/${a.subscription.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md border py-0.5 pr-2 pl-0.5 text-xs hover:border-primary/40"
                >
                  <SubscriptionLogo name={a.subscription.name} logoUrl={a.subscription.logoUrl} className="size-5 rounded [&_img]:size-3.5" />
                  {a.subscription.name}
                </Link>
              </li>
            ) : null,
          )}
        </ul>
        <Link href="/subscriptions" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
          Assign owners in the list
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
}: {
  title: string;
  items: AlertItem[];
  canEdit: boolean;
  onDismiss: (id: string) => void;
}) {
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
                "flex gap-3 rounded-xl border border-l-4 bg-card p-4",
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
                      className="inline-flex items-center gap-1.5 rounded-md border py-0.5 pr-2 pl-0.5 text-foreground hover:border-primary/40"
                    >
                      <SubscriptionLogo name={a.subscription.name} logoUrl={a.subscription.logoUrl} className="size-5 rounded [&_img]:size-3.5" />
                      {a.subscription.name}
                    </Link>
                  )}
                  {a.type === "NEW_SUBSCRIPTION_FOUND" && !closed && (
                    <Link href="/scanner" className="text-primary hover:underline">
                      Review in the scanner
                    </Link>
                  )}
                  <span>Since {formatDate(a.createdAt)}</span>
                  {a.sentAt && <span>· Emailed {relativeDays(a.sentAt)}</span>}
                  {closed && (
                    <span>
                      · {a.dismissedBy === "system" ? "Resolved on its own" : `Dismissed by ${a.dismissedBy}`}{" "}
                      {relativeDays(a.dismissedAt)}
                    </span>
                  )}
                </div>
              </div>
              {canEdit && !closed && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Dismiss: ${a.title}`}
                  title="Dismiss"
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
