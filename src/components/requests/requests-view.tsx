"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, Plus, ShoppingBag, X } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/router";
import { subscriptionCycle, yearlyCost, type ShownRequestStatus } from "@/server/requests/rules";
import { useTRPC } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { DetailSheet, type ApprovalStep } from "@/components/detail/detail-sheet";
import { RequestForm } from "./request-form";

type RequestRow = inferRouterOutputs<AppRouter>["request"]["list"]["requests"][number];

const TONE: Record<ShownRequestStatus, string> = {
  PENDING: "bg-warning/15 text-amber-800 dark:text-warning",
  APPROVED: "bg-accent text-accent-foreground",
  PURCHASED: "bg-success/10 text-success",
  REJECTED: "bg-danger/10 text-danger",
  CANCELLED: "bg-muted text-muted-foreground",
};

const FILTERS = ["open", "all"] as const;
type Filter = (typeof FILTERS)[number];
const OPEN: ShownRequestStatus[] = ["PENDING", "APPROVED"];

export function RequestsView() {
  const trpc = useTRPC();
  const t = useTranslations("requests");
  const f = useFormat();
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const { org, can, canEdit } = useOrganization();
  const allowed = !!org && can("requests");
  const list = useQuery(trpc.request.list.queryOptions(undefined, { enabled: allowed }));
  const [filter, setFilter] = useState<Filter>("open");
  // ?new=1 comes from the quick search ("Request a purchase").
  const [adding, setAdding] = useState(!!params.get("new"));
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries(trpc.request.pathFilter());
    // The count next to "Requests" in the sidebar comes from the server layout.
    router.refresh();
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const create = useMutation(
    trpc.request.create.mutationOptions({
      onSuccess: () => {
        toast.success(t("sent"));
        setAdding(false);
        refresh();
      },
      onError,
    }),
  );
  const decide = useMutation(
    trpc.request.decide.mutationOptions({
      onSuccess: (_r, v) => {
        toast.success(v.decision === "APPROVED" ? t("approved") : t("rejected"));
        setRejecting(null);
        setNote("");
        refresh();
      },
      onError,
    }),
  );
  const cancel = useMutation(trpc.request.cancel.mutationOptions({ onSuccess: () => (toast.success(t("withdrawn")), refresh()), onError }));
  const purchased = useMutation(trpc.request.markPurchased.mutationOptions({ onSuccess: () => (toast.success(t("markedPurchased")), refresh()), onError }));
  const busy = decide.isPending || cancel.isPending || purchased.isPending;

  const header = (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-pretty text-muted-foreground">{t("subtitle")}</p>
      </div>
      {allowed && (
        <Button onClick={() => setAdding(true)}>
          <Plus /> {t("new")}
        </Button>
      )}
    </header>
  );

  if (!org) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (!allowed) {
    return (
      <div className="space-y-6">
        {header}
        <UpgradePrompt feature="requests" pitch={t("pitch")} />
      </div>
    );
  }

  const all = list.data?.requests ?? [];
  const rows = filter === "open" ? all.filter((r) => OPEN.includes(r.status)) : all;
  const totals = list.data?.totals;
  const cadence = (r: RequestRow) => (r.cadence === "ONE_TIME" ? "" : t(`per_${r.cadence}`));

  return (
    <div className="space-y-6">
      {header}

      {list.isPending ? (
        <Skeleton className="h-72 w-full rounded-xl" />
      ) : list.isError || !totals ? (
        <p className="panel px-4 py-6 text-sm text-danger">{list.error?.message}</p>
      ) : (
        <>
          <dl className="panel grid grid-cols-1 gap-px overflow-hidden bg-border sm:grid-cols-3">
            <div className="bg-card p-4 sm:p-5">
              <dt className="eyebrow text-[10px] text-muted-foreground">{t("sumPending")}</dt>
              <dd className={cn("figure mt-2 text-3xl font-medium", totals.pending > 0 && "text-amber-800 dark:text-warning")}>{totals.pending}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">
                {totals.pendingYearly.length > 0
                  ? t("sumPendingYearly", { amount: totals.pendingYearly.map((y) => f.money(y.amount, y.currency)).join(" + ") })
                  : t("sumPendingNone")}
              </dd>
            </div>
            <div className="bg-card p-4 sm:p-5">
              <dt className="eyebrow text-[10px] text-muted-foreground">{t("sumToBuy")}</dt>
              <dd className="figure mt-2 text-3xl font-medium">{totals.toBuy}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{t("sumToBuyNote")}</dd>
            </div>
            <div className="bg-card p-4 sm:p-5">
              <dt className="eyebrow text-[10px] text-muted-foreground">{t("sumPurchased")}</dt>
              <dd className="figure mt-2 text-3xl font-medium">{totals.purchased}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{t("sumPurchasedNote")}</dd>
            </div>
          </dl>

          <div role="group" aria-label={t("filterLabel")} className="inline-flex rounded-lg border bg-card p-0.5 text-sm shadow-paper">
            {FILTERS.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  "rounded-md px-3 py-1 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  filter === key ? "bg-ink text-ink-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(`filter_${key}`)}
                <span className="num ml-1.5 text-xs opacity-70">{key === "open" ? all.filter((r) => OPEN.includes(r.status)).length : all.length}</span>
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
              <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <ShoppingBag className="size-5" aria-hidden />
              </span>
              <p className="mt-3 font-medium">{all.length === 0 ? t("emptyTitle") : t("emptyOpen")}</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-pretty text-muted-foreground">{all.length === 0 ? t("emptyBody") : t("emptyOpenBody")}</p>
              {all.length === 0 && (
                <Button className="mt-5" onClick={() => setAdding(true)}>
                  <Plus /> {t("new")}
                </Button>
              )}
            </div>
          ) : (
            <ul className="panel divide-y">
              {rows.map((r) => {
                const cycle = subscriptionCycle(r.cadence);
                const addHref = cycle
                  ? `/subscriptions/new?name=${encodeURIComponent(r.title)}&amount=${r.amount}&currency=${r.currency}&cycle=${cycle}`
                  : "/expenses?new=1";
                return (
                  <li key={r.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button
                            type="button"
                            onClick={() => setViewing(r.id)}
                            className="text-left font-medium [overflow-wrap:anywhere] hover:underline focus-visible:underline focus-visible:outline-none"
                          >
                            {r.title}
                          </button>
                          <span className={cn("stamp", TONE[r.status])}>{t(`status_${r.status}`)}</span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[t("askedBy", { name: r.requesterName, date: f.day(r.createdAt) }), r.vendor, r.departmentName, r.neededBy ? t("neededBy", { date: f.day(r.neededBy) }) : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <p className="text-right whitespace-nowrap">
                        <span className="figure text-xl font-medium">{f.money(r.amount, r.currency, { cents: true })}</span>
                        <span className="text-xs text-muted-foreground">{cadence(r)}</span>
                        {r.cadence === "MONTHLY" && <span className="block text-xs text-muted-foreground">{t("yearly", { amount: f.money(yearlyCost(r.amount, r.cadence), r.currency) })}</span>}
                      </p>
                    </div>

                    {r.reason && <p className="mt-3 max-w-2xl text-sm text-pretty whitespace-pre-line [overflow-wrap:anywhere]">{r.reason}</p>}

                    {r.decidedAt && r.decidedByName && (
                      <p className="mt-3 text-xs text-muted-foreground">
                        {t(r.status === "REJECTED" ? "rejectedBy" : "approvedBy", { name: r.decidedByName, date: f.day(r.decidedAt) })}
                        {r.decisionNote && <span className="text-foreground"> — “{r.decisionNote}”</span>}
                        {r.purchasedAt && ` · ${t("purchasedOn", { date: f.day(r.purchasedAt) })}`}
                      </p>
                    )}

                    {rejecting === r.id ? (
                      <div className="mt-4 space-y-2 rounded-lg border bg-muted/40 p-3">
                        <label htmlFor={`note-${r.id}`} className="text-sm font-medium">
                          {t("rejectNote")}
                        </label>
                        <Textarea id={`note-${r.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder={t("rejectNotePh")} className="bg-card" />
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="destructive" disabled={busy} onClick={() => decide.mutate({ id: r.id, decision: "REJECTED", note: note.trim() || null })}>
                            {t("rejectConfirm")}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => (setRejecting(null), setNote(""))}>
                            {t("cancel")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      (r.can.decide || r.can.withdraw || r.can.markPurchased) && (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          {r.can.decide && (
                            <>
                              <Button size="sm" disabled={busy} onClick={() => decide.mutate({ id: r.id, decision: "APPROVED", note: null })}>
                                <Check /> {t("approve")}
                              </Button>
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => (setRejecting(r.id), setNote(""))}>
                                <X /> {t("reject")}
                              </Button>
                            </>
                          )}
                          {r.can.markPurchased && (
                            <>
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => purchased.mutate({ id: r.id })}>
                                <Check /> {t("markPurchased")}
                              </Button>
                              {canEdit && (
                                <Link href={addHref} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                                  <Plus /> {cycle ? t("addSubscription") : t("addExpense")}
                                </Link>
                              )}
                            </>
                          )}
                          {r.can.withdraw && (
                            <Button size="sm" variant="ghost" className="text-danger sm:ml-auto" disabled={busy} onClick={() => cancel.mutate({ id: r.id })}>
                              {t("withdraw")}
                            </Button>
                          )}
                        </div>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <RequestDetail request={all.find((r) => r.id === viewing) ?? null} onClose={() => setViewing(null)} />

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("newTitle")}</DialogTitle>
            <DialogDescription>{t("newIntro")}</DialogDescription>
          </DialogHeader>
          <RequestForm pending={create.isPending} onSubmit={(values) => create.mutate(values)} onCancel={() => setAdding(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** A request in the side panel: the details, each step of the approval, and its history. */
function RequestDetail({ request: r, onClose }: { request: RequestRow | null; onClose: () => void }) {
  const t = useTranslations("requests");
  const td = useTranslations("detailSheet");
  const f = useFormat();
  if (!r) return <DetailSheet open={false} onOpenChange={() => onClose()} eyebrow="" title="" facts={[]} entity={null} />;

  const decided = r.decidedAt && r.decidedByName ? { name: r.decidedByName, date: f.day(r.decidedAt, true) } : null;
  const note = r.decisionNote ? ` — “${r.decisionNote}”` : "";
  const approval: ApprovalStep[] = [
    { label: td("stepAsked"), detail: t("askedBy", { name: r.requesterName, date: f.day(r.createdAt, true) }), state: "done" },
    r.status === "PENDING"
      ? { label: td("stepDecision"), detail: td("stepDecisionWaiting"), state: "current" }
      : r.status === "REJECTED"
        ? { label: td("stepRejected"), detail: decided ? t("rejectedBy", decided) + note : undefined, state: "stopped" }
        : r.status === "CANCELLED"
          ? { label: td("stepWithdrawn"), state: "stopped" }
          : { label: td("stepApproved"), detail: decided ? t("approvedBy", decided) + note : undefined, state: "done" },
    ...(r.status === "REJECTED" || r.status === "CANCELLED"
      ? []
      : [
          r.status === "PURCHASED" && r.purchasedAt
            ? ({ label: td("stepBought"), detail: t("purchasedOn", { date: f.day(r.purchasedAt, true) }), state: "done" } as const)
            : ({ label: td("stepBuy"), detail: r.status === "APPROVED" ? td("stepBuyWaiting") : undefined, state: r.status === "APPROVED" ? "current" : "todo" } as const),
        ]),
  ];

  return (
    <DetailSheet
      open
      onOpenChange={(open) => !open && onClose()}
      eyebrow={td("request")}
      title={r.title}
      amount={
        <>
          {f.money(r.amount, r.currency, { cents: true })}
          {r.cadence !== "ONE_TIME" && <span className="ml-1 font-sans text-sm text-muted-foreground">{t(`per_${r.cadence}`)}</span>}
        </>
      }
      status={<span className={cn("stamp", TONE[r.status])}>{t(`status_${r.status}`)}</span>}
      facts={[
        { label: td("requestedBy"), value: r.requesterName },
        { label: t("fVendor"), value: r.vendor ?? "—" },
        { label: t("fDepartment"), value: r.departmentName ?? "—" },
        { label: t("fNeededBy"), value: r.neededBy ? <span className="num">{f.day(r.neededBy, true)}</span> : "—" },
        ...(r.cadence !== "ONE_TIME" ? [{ label: td("perYear"), value: <span className="num">{f.money(yearlyCost(r.amount, r.cadence), r.currency)}</span> }] : []),
      ]}
      body={r.reason ? <p className="rounded-lg border bg-muted/40 p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{r.reason}</p> : undefined}
      approval={approval}
      entity={{ type: "purchaseRequest", id: r.id }}
    />
  );
}
