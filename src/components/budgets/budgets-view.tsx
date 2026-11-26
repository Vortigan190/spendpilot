"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Gauge, ListFilter, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { INTL_LOCALE } from "@/i18n/config";
import { useFormat } from "@/i18n/use-format";
import type { AppRouter } from "@/server/trpc/router";
import { useTRPC } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { BudgetBadge, BudgetBar } from "./budget-bar";
import { BudgetForm, type BudgetFormValues } from "./budget-form";

type BudgetRow = inferRouterOutputs<AppRouter>["budget"]["list"]["budgets"][number];

const EXPENSE_PERIOD = { MONTHLY: "thisMonth", QUARTERLY: "quarter", YEARLY: "year" } as const;

/** Where "See expenses" goes for a budget: the same period and, when it has one, the category or department. */
function expensesHref(b: BudgetRow) {
  const q = new URLSearchParams({ period: EXPENSE_PERIOD[b.period] });
  if (b.scope === "CATEGORY" && b.category) q.set("category", b.category);
  if (b.scope === "DEPARTMENT" && b.departmentId) q.set("department", b.departmentId);
  return `/expenses?${q}`;
}

export function BudgetsView() {
  const trpc = useTRPC();
  const t = useTranslations("budgets");
  const tcat = useTranslations("expenseCategory");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { org } = useOrganization();
  const isAdmin = org?.me.role === "OWNER" || org?.me.role === "ADMIN";
  const [editing, setEditing] = useState<BudgetRow | "new" | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const list = useQuery(trpc.budget.list.queryOptions());
  const refresh = () => {
    queryClient.invalidateQueries(trpc.budget.pathFilter());
    queryClient.invalidateQueries(trpc.alert.pathFilter());
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const done = (msg: string) => () => {
    toast.success(msg);
    setEditing(null);
    setConfirming(null);
    refresh();
  };
  const create = useMutation(trpc.budget.create.mutationOptions({ onSuccess: done(t("created")), onError }));
  const update = useMutation(trpc.budget.update.mutationOptions({ onSuccess: done(t("saved")), onError }));
  const remove = useMutation(trpc.budget.remove.mutationOptions({ onSuccess: done(t("deleted")), onError }));

  function submit(values: BudgetFormValues) {
    if (editing && editing !== "new") update.mutate({ ...values, id: editing.id });
    else create.mutate(values);
  }

  const periodLabel = (b: BudgetRow) => {
    const p = b.progress.period;
    if (b.period === "MONTHLY") {
      return new Intl.DateTimeFormat(INTL_LOCALE[f.locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(p.start),
      );
    }
    return b.period === "QUARTERLY" ? t("quarterLabel", { q: p.index, year: p.year }) : String(p.year);
  };
  const what = (b: BudgetRow) =>
    b.scope === "CATEGORY" && b.category
      ? tcat(b.category)
      : b.scope === "DEPARTMENT"
        ? t("whatDEPARTMENT", { name: b.departmentName ?? "—" })
        : t(`what${b.scope}`);

  const data = list.data;
  const limit = data?.usage.limit ?? null;
  const full = limit !== null && (data?.usage.count ?? 0) >= limit;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setEditing("new")} disabled={full}>
            <Plus /> {t("add")}
          </Button>
        )}
      </div>

      {org && !isAdmin && <p className="rounded-xl border bg-muted px-4 py-3 text-sm">{t("viewerNote")}</p>}
      {isAdmin && full && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          {t("limitReached", { limit: limit! })}{" "}
          <Link href="/settings/billing" className="font-medium underline-offset-4 hover:underline">
            {t("seePlans")}
          </Link>
        </p>
      )}

      {list.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : !data ? (
        <p className="text-sm text-danger">{t("loadError")}</p>
      ) : data.budgets.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Gauge className="size-5" />
          </span>
          <h2 className="mt-4 font-semibold">{t("empty")}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
          {isAdmin && (
            <Button className="mt-5" onClick={() => setEditing("new")}>
              <Plus /> {t("add")}
            </Button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {data.budgets.map((b) => {
            const p = b.progress;
            const money = (n: number) => f.money(n, b.currency);
            return (
              <li key={b.id} className="flex min-w-0 flex-col rounded-xl border bg-card p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{b.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {what(b)} · {periodLabel(b)}
                    </p>
                  </div>
                  <BudgetBadge level={p.level} willExceed={p.willExceed} />
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button variant="ghost" size="icon" className="-mt-1 -mr-2" aria-label={t("actionsFor", { name: b.name })} />}
                    >
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {b.scope !== "SUBSCRIPTIONS" && (
                        <DropdownMenuItem render={<Link href={expensesHref(b)} />}>
                          <ListFilter /> {t("seeExpenses")}
                        </DropdownMenuItem>
                      )}
                      {isAdmin && (
                        <DropdownMenuItem onClick={() => setEditing(b)}>
                          <Pencil /> {t("edit")}
                        </DropdownMenuItem>
                      )}
                      {isAdmin && (
                        <DropdownMenuItem variant="destructive" onClick={() => setConfirming(b.id)}>
                          <Trash2 /> {t("delete")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                  <span className={`num text-2xl font-semibold tracking-tight ${p.level === "over" ? "text-danger" : ""}`}>
                    {money(p.spent)}
                  </span>
                  <span className="num text-sm text-muted-foreground">{t("spentOf", { amount: money(b.amount) })}</span>
                </p>
                <div className="mt-2">
                  <BudgetBar ratio={p.ratio} committedRatio={b.amount > 0 ? p.committed / b.amount : 0} warnAt={b.warnAt} level={p.level} />
                </div>
                <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className={p.remaining < 0 ? "font-medium text-danger" : ""}>
                    {p.remaining < 0 ? t("overBy", { amount: money(-p.remaining) }) : t("left", { amount: money(p.remaining) })}
                  </span>
                  <span>{t("daysLeft", { count: p.period.daysLeft })}</span>
                </div>
                <div className="mt-3 space-y-1 border-t pt-3 text-xs text-muted-foreground">
                  {p.committed > p.spent && <p>{t("committed", { amount: money(p.committed) })}</p>}
                  {b.scope === "ALL" && (
                    <p>{t("split", { expenses: money(p.fromExpenses), subscriptions: money(p.fromSubscriptions) })}</p>
                  )}
                  <p>{t("warnMark", { pct: b.warnAt })}</p>
                  {p.otherCurrencies > 0 && <p>{t("otherCurrencies", { count: p.otherCurrencies })}</p>}
                </div>

                {confirming === b.id && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3 text-sm">
                    <p className="min-w-0 flex-1">{t("confirmDelete", { name: b.name })}</p>
                    <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: b.id })}>
                      {t("delete")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>
                      {t("cancel")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {data && limit !== null && data.budgets.length > 0 && (
        <p className="text-xs text-muted-foreground">{t("usage", { count: data.usage.count, limit })}</p>
      )}

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? t("newTitle") : t("editTitle")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing !== null && (
              <BudgetForm
                key={editing === "new" ? "new" : editing.id}
                initial={editing === "new" ? undefined : editing}
                pending={create.isPending || update.isPending}
                onSubmit={submit}
                onCancel={() => setEditing(null)}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
