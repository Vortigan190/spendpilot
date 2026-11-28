"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Check, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";
import type { SubscriptionDTO } from "@/types";
import { SubscriptionFilters, type Filters, type View } from "./subscription-filters";
import { SubscriptionCards, SubscriptionTable } from "./subscription-table";

/** Rows on screen before "Show the others". */
const PAGE = 15;

export function SubscriptionsView({ initialStatus }: { initialStatus?: Filters["status"] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const t = useTranslations("subs");
  const f = useFormat();
  const { categories, members, canEdit, can } = useOrganization();
  const [filters, setFilters] = useState<Filters>({
    search: "",
    categoryId: "",
    status: initialStatus ?? "",
    ownerId: "",
  });
  const [view, setView] = useState<View>("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Long lists open a page at a time, so the first screen stays readable.
  const [shown, setShown] = useState(PAGE);

  const deferred = useDeferredValue(filters);
  const input = useMemo(
    () => ({
      search: deferred.search || undefined,
      categoryId: deferred.categoryId || undefined,
      status: deferred.status || undefined,
      ownerId: deferred.ownerId || undefined,
    }),
    [deferred],
  );
  const listOptions = trpc.subscription.list.queryOptions(input);
  const list = useQuery({ ...listOptions, placeholderData: (prev) => prev });
  const rows = list.data ?? [];

  const invalidate = () => queryClient.invalidateQueries(trpc.subscription.pathFilter());

  // Inline edits: update the cached row right away, roll back on error.
  const update = useMutation(
    trpc.subscription.update.mutationOptions({
      onMutate: async ({ id, data }) => {
        await queryClient.cancelQueries({ queryKey: listOptions.queryKey });
        const prev = queryClient.getQueryData<SubscriptionDTO[]>(listOptions.queryKey);
        queryClient.setQueryData<SubscriptionDTO[]>(listOptions.queryKey, (old) =>
          old?.map((s) =>
            s.id !== id
              ? s
              : {
                  ...s,
                  ...("categoryId" in data && {
                    categoryId: data.categoryId ?? null,
                    categoryName: categories.find((c) => c.id === data.categoryId)?.name ?? null,
                    categoryColor: categories.find((c) => c.id === data.categoryId)?.color ?? null,
                  }),
                  ...("ownerId" in data && {
                    ownerId: data.ownerId ?? null,
                    ownerName: members.find((m) => m.id === data.ownerId)?.name ?? null,
                  }),
                },
          ),
        );
        return { prev };
      },
      onError: (e, _v, ctx) => {
        if (ctx?.prev) queryClient.setQueryData(listOptions.queryKey, ctx.prev);
        toast.error(e.message);
      },
      onSettled: invalidate,
    }),
  );

  const bulk = useMutation(
    trpc.subscription.bulk.mutationOptions({
      onSuccess: (res, vars) => {
        const key = {
          archive: "bulkArchived",
          categorize: "bulkCategorized",
          assignOwner: "bulkAssigned",
          markReviewed: "bulkReviewed",
        }[vars.action.type];
        toast.success(t(key, { count: res.count }));
        setSelected(new Set());
        invalidate();
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  const resolve = useMutation(
    trpc.subscription.resolvePending.mutationOptions({
      onSuccess: (res, vars) => {
        toast.success(t(vars.accept ? "imported" : "dismissed", { count: res.count }));
        setSelected(new Set());
        invalidate();
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const visible = rows.slice(0, shown);
  const toggleAll = () =>
    setSelected((s) => (visible.every((r) => s.has(r.id)) ? new Set() : new Set(visible.map((r) => r.id))));

  const ids = [...selected].filter((id) => rows.some((r) => r.id === id));
  const pendingIds = rows.filter((r) => r.status === "PENDING_REVIEW").map((r) => r.id);
  const active = rows.filter((r) => ["ACTIVE", "TRIAL", "PAST_DUE"].includes(r.status));
  const monthly = active.reduce((s, r) => s + r.monthlyCost, 0);
  // Totals are shown in the currency most of these subscriptions use.
  const currency = active[0]?.currency ?? rows[0]?.currency ?? "EUR";
  const soon = active.filter((r) => r.nextRenewalDate && daysUntil(r.nextRenewalDate) <= 7).length;
  const orphans = active.filter((r) => !r.ownerId).length;
  const trials = rows.filter((r) => r.status === "TRIAL").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title">{t("title")}</h1>
          <p className="mt-2 text-[0.9375rem] font-medium text-muted-foreground">
            {t("shown", { count: rows.length })} ·{" "}
            {t.rich("activeMonthly", {
              amount: () => <span className="num font-semibold text-foreground">{f.money(monthly, currency)}</span>,
            })}
          </p>
        </div>
        {canEdit && (
          <Link href="/subscriptions/new" className={buttonVariants({ size: "lg" })}>
            <Plus /> {t("add")}
          </Link>
        )}
      </div>

      {rows.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat tone="bg-sun text-ink" label={t("statMonthly")} value={f.money(monthly, currency)} note={t("statMonthlyNote", { count: active.length })} />
          <Stat tone="bg-rose text-ink" label={t("statSoon")} value={String(soon)} note={t("statSoonNote", { count: soon })} />
          <Stat tone="bg-lilac text-ink" label={t("statNoOwner")} value={String(orphans)} note={t("statNoOwnerNote")} />
          <Stat tone="bg-ink text-sun" label={t("statTrial")} value={String(trials)} note={t("statTrialNote")} />
        </dl>
      )}

      <SubscriptionFilters
        value={filters}
        onChange={(f) => {
          setFilters(f);
          setSelected(new Set());
          setShown(PAGE);
        }}
        view={view}
        onViewChange={setView}
        categories={categories}
        members={members}
      />

      {canEdit && pendingIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-line bg-sun px-4 py-3 text-sm text-ink">
          <span className="flex-1">
            {t.rich("pendingBanner", { count: pendingIds.length, b: (c) => <strong>{c}</strong> })}
          </span>
          <Button size="sm" variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate({ ids: pendingIds, accept: false })}>
            <X /> {t("dismissAll")}
          </Button>
          <Button size="sm" disabled={resolve.isPending} onClick={() => resolve.mutate({ ids: pendingIds, accept: true })}>
            <Check /> {t("importAll", { count: pendingIds.length })}
          </Button>
        </div>
      )}

      {canEdit && ids.length > 0 && (
        <div className="panel sticky top-20 z-20 flex flex-wrap items-center gap-2 px-3 py-2">
          <span className="mr-auto text-sm font-medium">{t("selected", { count: ids.length })}</span>
          {can("teamOwnership") && (
            <NativeSelect
              aria-label={t("assignOwnerTo")}
              value=""
              onChange={(e) => e.target.value && bulk.mutate({ ids, action: { type: "assignOwner", ownerId: e.target.value === "none" ? null : e.target.value } })}
              className="w-40"
            >
              <option value="">{t("assignOwnerPlaceholder")}</option>
              <option value="none">{t("removeOwner")}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
              ))}
            </NativeSelect>
          )}
          <NativeSelect
            aria-label={t("setCategoryOf")}
            value=""
            onChange={(e) => e.target.value && bulk.mutate({ ids, action: { type: "categorize", categoryId: e.target.value === "none" ? null : e.target.value } })}
            className="w-40"
          >
            <option value="">{t("setCategoryPlaceholder")}</option>
            <option value="none">{t("uncategorized")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </NativeSelect>
          <Button size="sm" variant="outline" disabled={bulk.isPending} onClick={() => bulk.mutate({ ids, action: { type: "markReviewed" } })}>
            <Check /> {t("markReviewed")}
          </Button>
          <Button size="sm" variant="destructive" disabled={bulk.isPending} onClick={() => bulk.mutate({ ids, action: { type: "archive" } })}>
            <Archive /> {t("archive")}
          </Button>
        </div>
      )}

      {list.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-2xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState filtered={Object.values(filters).some(Boolean)} canEdit={canEdit} />
      ) : (
        <div className="panel overflow-hidden shadow-raised">
          {view === "cards" ? (
            <div className="p-4 sm:p-5">
              <SubscriptionCards rows={visible} />
            </div>
          ) : (
            <>
              <div className="hidden sm:block">
                <SubscriptionTable
                  rows={visible}
                  selected={selected}
                  onToggle={toggle}
                  onToggleAll={toggleAll}
                  canEdit={canEdit}
                  canAssignOwners={can("teamOwnership")}
                  categories={categories}
                  members={members}
                  onInlineChange={(id, patch) => update.mutate({ id, data: patch })}
                />
              </div>
              <div className="p-3 sm:hidden">
                <SubscriptionCards rows={visible} />
              </div>
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-[3px] border-line bg-background px-4 py-3 sm:px-5">
            <p className="eyebrow text-muted-foreground">{t("shownOf", { shown: visible.length, total: rows.length })}</p>
            {rows.length > visible.length && (
              <Button size="sm" variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                {t("showMore", { count: rows.length - visible.length })}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Whole days from now to a date (negative once it has passed). */
function daysUntil(date: Date | string) {
  return (new Date(date).getTime() - Date.now()) / 86_400_000;
}

/** One headline figure in a coloured card that jumps under the pointer. */
function Stat({ tone, label, value, note }: { tone: string; label: string; value: string; note: string }) {
  return (
    <div className={`pop min-w-0 p-4 sm:p-5 ${tone}`}>
      <dt className="eyebrow text-[0.6875rem] sm:text-xs">{label}</dt>
      <dd className="figure mt-2 text-2xl break-words min-[360px]:text-[1.75rem] sm:text-[2.5rem]">{value}</dd>
      <dd className="mt-1 text-xs font-medium opacity-80 sm:text-sm">{note}</dd>
    </div>
  );
}

function EmptyState({ filtered, canEdit }: { filtered: boolean; canEdit: boolean }) {
  const t = useTranslations("subs");
  return (
    <div className="panel border-dashed px-6 py-16 text-center">
      <p className="display text-3xl">{filtered ? t("emptyFilteredTitle") : t("noneYet")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{filtered ? t("emptyFilteredBody") : t("emptyBody")}</p>
      {!filtered && canEdit && (
        <Link href="/subscriptions/new" className={buttonVariants({ className: "mt-5" })}>
          <Plus /> {t("add")}
        </Link>
      )}
    </div>
  );
}
