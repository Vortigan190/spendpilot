"use client";

import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { CopyCheck, FileCode2, FileUp, Plus, Receipt, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, type ExpenseCategory, type ShownStatus } from "@/server/expenses/rules";
import type { ExpenseDTO } from "@/server/trpc/routers/expense";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { FxNoteLine } from "@/components/layout/fx-note";
import { ExpenseDetail } from "./expense-detail";
import { EInvoiceBulk, type BulkFile } from "./einvoice-bulk";
import { ExpenseForm, type ExpenseFormValues, type ExpensePrefill } from "./expense-form";
import { ExpenseTable } from "./expense-table";

type Period = "thisMonth" | "lastMonth" | "quarter" | "3m" | "year" | "all";
const PERIODS: { key: Period; label: string }[] = [
  { key: "thisMonth", label: "periodThisMonth" },
  { key: "lastMonth", label: "periodLastMonth" },
  { key: "quarter", label: "periodQuarter" },
  { key: "3m", label: "period3m" },
  { key: "year", label: "periodYear" },
  { key: "all", label: "periodAll" },
];

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** From/to (inclusive) for a period, as calendar days. */
function rangeOf(period: Period, now = new Date()): { from?: string; to?: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case "thisMonth":
      return { from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)) };
    case "lastMonth":
      return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) };
    case "quarter": {
      const q = m - (m % 3);
      return { from: ymd(new Date(y, q, 1)), to: ymd(new Date(y, q + 3, 0)) };
    }
    case "3m":
      return { from: ymd(new Date(y, m - 2, 1)), to: ymd(new Date(y, m + 1, 0)) };
    case "year":
      return { from: ymd(new Date(y, 0, 1)), to: ymd(new Date(y, 11, 31)) };
    default:
      return {};
  }
}

/** Starts over whenever the address changes, so links with filters work from inside the page too. */
export function ExpensesView() {
  const params = useSearchParams();
  return <ExpensesList key={params.toString()} />;
}

function ExpensesList() {
  const trpc = useTRPC();
  const t = useTranslations("expenses");
  const tcat = useTranslations("expenseCategory");
  const tstatus = useTranslations("expenseStatus");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { org, canEdit, canManage, isAdmin, canEditExpense } = useOrganization();
  const canDelete = isAdmin;

  // ?supplier= and ?department= come from the suppliers and departments pages;
  // ?q= and ?new=1 from the quick search (a found expense, "Add an expense").
  const params = useSearchParams();
  const [supplierId, setSupplierId] = useState(params.get("supplier") ?? "");
  const [departmentId, setDepartmentId] = useState(params.get("department") ?? "");
  const [projectId, setProjectId] = useState(params.get("project") ?? "");
  const asPeriod = (p: string | null): Period | null =>
    PERIODS.some((x) => x.key === p) ? (p as Period) : null;
  const [period, setPeriod] = useState<Period>(
    asPeriod(params.get("period")) ?? (params.get("supplier") || params.get("department") || params.get("project") || params.get("q") ? "all" : "3m"),
  );
  const [category, setCategory] = useState<ExpenseCategory | "">(
    (EXPENSE_CATEGORIES as readonly string[]).includes(params.get("category") ?? "") ? (params.get("category") as ExpenseCategory) : "",
  );
  const [status, setStatus] = useState<ShownStatus | "">("");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [editing, setEditing] = useState<ExpenseDTO | "new" | null>(params.get("new") ? "new" : null);
  // By id, so the panel shows the fresh row after "mark as paid".
  const [viewing, setViewing] = useState<string | null>(null);

  const input = useMemo(
    () => ({
      ...rangeOf(period),
      category: category || undefined,
      status: status || undefined,
      supplierId: supplierId || undefined,
      departmentId: departmentId || undefined,
      projectId: projectId || undefined,
      q: q.trim() || undefined,
    }),
    [period, category, status, supplierId, departmentId, projectId, q],
  );
  const departments = useQuery(trpc.department.list.queryOptions()).data ?? [];
  const projects = useQuery(trpc.project.list.queryOptions()).data ?? [];
  const list = useQuery(trpc.expense.list.queryOptions(input));
  const summary = useQuery(trpc.expense.summary.queryOptions());
  const refresh = () => queryClient.invalidateQueries(trpc.expense.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);

  const create = useMutation(
    trpc.expense.create.mutationOptions({
      onSuccess: (r) => {
        if (r.lookAlike) {
          const twin = r.lookAlike;
          toast.warning(t("lookAlike", { name: twin.description, date: f.day(twin.expenseDate, true) }), {
            action: { label: t("lookAlikeOpen"), onClick: () => setViewing(twin.id) },
            duration: 10_000,
          });
        } else toast.success(t("created"));
        setEditing(null);
        setPrefill(null);
        refresh();
      },
      onError,
    }),
  );
  const dups = useQuery(trpc.expense.duplicates.queryOptions());

  // E-invoice (.xml / .xml.p7m): read on the server, then the form opens filled in to check.
  const [prefill, setPrefill] = useState<ExpensePrefill | null>(null);
  const eInvoiceInput = useRef<HTMLInputElement>(null);
  const [bulk, setBulk] = useState<BulkFile[] | null>(null);
  const readEInvoice = useMutation(
    trpc.expense.readEInvoice.mutationOptions({
      onSuccess: (r) => {
        if (r.kind === "creditNote") toast.warning(t("einvoiceCreditNote"));
        else if (r.kind === "other") toast.warning(t("einvoiceOtherType"));
        if (r.documents > 1) toast.warning(t("einvoiceBatch", { count: r.documents }));
        setPrefill(r.prefill);
        setEditing("new");
      },
      onError,
    }),
  );
  async function encode(file: File): Promise<BulkFile> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { fileName: file.name, base64: btoa(bin) };
  }
  // One file opens the form to check before saving; several import as a batch.
  async function onEInvoice(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    const tooBig = files.filter((f) => f.size > 5 * 1024 * 1024);
    if (tooBig.length) return void toast.error(t("einvoiceTooBig"));
    if (files.length > 100) return void toast.error(t("bulkTooMany"));
    if (files.length === 1) readEInvoice.mutate(await encode(files[0]));
    else setBulk(await Promise.all(files.map(encode)));
  }
  const notDuplicate = useMutation(
    trpc.expense.markNotDuplicate.mutationOptions({ onSuccess: () => (toast.success(t("notDuplicateDone")), refresh()), onError }),
  );
  const update = useMutation(
    trpc.expense.update.mutationOptions({
      onSuccess: () => {
        toast.success(t("saved"));
        setEditing(null);
        refresh();
      },
      onError,
    }),
  );
  const markPaid = useMutation(
    trpc.expense.markPaid.mutationOptions({ onSuccess: () => (toast.success(t("markedPaid")), refresh()), onError }),
  );
  const restore = useMutation(
    trpc.expense.restore.mutationOptions({ onSuccess: () => (toast.success(t("restored")), refresh()), onError }),
  );
  const remove = useMutation(
    trpc.expense.remove.mutationOptions({
      onSuccess: ({ id }) => {
        refresh();
        toast.success(t("deleted"), { action: { label: t("undo"), onClick: () => restore.mutate({ id }) } });
      },
      onError,
    }),
  );

  function submit(values: ExpenseFormValues) {
    if (editing && editing !== "new") update.mutate({ ...values, id: editing.id });
    else create.mutate(values);
  }

  const s = summary.data;
  const items = list.data ?? [];
  const viewed = viewing ? (items.find((e) => e.id === viewing) ?? dups.data?.flat().find((e) => e.id === viewing) ?? null) : null;
  const limitReached = !!s?.usage.limit && s.usage.added >= s.usage.limit;
  const filtered = !!(category || status || supplierId || departmentId || projectId || q.trim()) || period !== "3m";
  const supplierLabel = supplierId ? (items.find((e) => e.supplierId === supplierId)?.supplierName ?? "…") : null;
  // Period total in the main currency only: currencies are never added together.
  const mainCurrency = s?.currency ?? "EUR";
  const periodTotal = items
    .filter((e) => e.status !== "CANCELLED" && e.currency === mainCurrency)
    .reduce((sum, e) => sum + e.amount, 0);
  const change = s && s.lastMonth > 0 ? (s.thisMonth - s.lastMonth) / s.lastMonth : null;
  const maxCat = Math.max(1, ...(s?.byCategory.map((c) => c.total) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Link href="/expenses/import" className={buttonVariants({ variant: "outline" })}>
              <FileUp /> {t("importCsv")}
            </Link>
            <Button variant="outline" disabled={limitReached || readEInvoice.isPending} onClick={() => eInvoiceInput.current?.click()}>
              <FileCode2 /> {readEInvoice.isPending ? t("einvoiceReading") : t("einvoiceImport")}
            </Button>
            <input
              ref={eInvoiceInput}
              type="file"
              accept=".xml,.p7m,application/xml,text/xml,application/pkcs7-mime"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-label={t("einvoiceImport")}
              onChange={onEInvoice}
            />
            <Button onClick={() => (setPrefill(null), setEditing("new"))} disabled={limitReached}>
              <Plus /> {t("add")}
            </Button>
          </div>
        )}
      </div>

      {!canEdit && org && <p className="rounded-2xl border border-line bg-muted px-4 py-3 text-sm">{t("viewerNote")}</p>}
      {canEdit && !canManage && <p className="text-sm text-muted-foreground">{t("editorNote")}</p>}
      {canEdit && limitReached && s?.usage.limit && (
        <p className="rounded-2xl border border-line bg-butter px-4 py-3 text-sm text-ink">
          {t("limitReached", { limit: s.usage.limit })}{" "}
          <Link href="/settings/billing" className="font-medium underline-offset-4 hover:underline">
            {t("seePlans")}
          </Link>
        </p>
      )}

      {/* Summary */}
      {summary.isPending ? (
        <Skeleton className="h-28 w-full rounded-2xl" />
      ) : s ? (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
            <Stat label={t("thisMonth")} value={f.money(s.thisMonth, s.currency)}>
              {change === null ? t("noLast") : t("vsLast", { pct: f.percent(change) })}
            </Stat>
            <Stat label={t("toPay")} value={f.money(s.toPay, s.currency)}>
              {t("toPayHint")}
            </Stat>
            <Stat label={t("overdue")} value={f.money(s.overdue.total, s.currency)} danger={s.overdue.count > 0}>
              {s.overdue.count > 0 ? (
                <button type="button" className="underline-offset-4 hover:underline" onClick={() => (setStatus("OVERDUE"), setPeriod("all"))}>
                  {t("overdueHint", { count: s.overdue.count })}
                </button>
              ) : (
                t("overdueHint", { count: 0 })
              )}
            </Stat>
            <Stat
              label={t("allowance")}
              value={s.usage.limit ? t("allowanceValue", { added: s.usage.added, limit: s.usage.limit }) : String(s.usage.added)}
            >
              {s.usage.limit ? t("allowanceHint") : ""}
            </Stat>
          </dl>
          <FxNoteLine note={s.fx} />
          {s.otherCurrencies > 0 && (
            <p className="text-xs text-muted-foreground">{t("otherCurrencies", { count: s.otherCurrencies })}</p>
          )}
          {s.byCategory.length > 0 && (
            <section aria-labelledby="by-cat" className="panel p-4">
              <h2 id="by-cat" className="text-sm font-semibold">
                {t("byCategory")}
              </h2>
              <ul className="mt-3 space-y-2">
                {s.byCategory.map((c) => (
                  <li key={c.category} className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr_auto]">
                    <button
                      type="button"
                      className="truncate text-left text-muted-foreground hover:text-foreground"
                      onClick={() => (setCategory(c.category), setPeriod("thisMonth"))}
                    >
                      {tcat(c.category)}
                    </button>
                    <span className="h-2 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(c.total / maxCat) * 100}%` }} />
                    </span>
                    <span className="num text-right">{f.money(c.total, s.currency)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <p className="text-sm text-danger">{t("loadError")}</p>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="pl-8" />
        </div>
        <NativeSelect aria-label={t("period")} value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="w-auto">
          {PERIODS.map((p) => (
            <option key={p.key} value={p.key}>
              {t(p.label)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("colCategory")}
          value={category}
          onChange={(e) => setCategory(e.target.value as ExpenseCategory | "")}
          className="w-auto"
        >
          <option value="">{t("allCategories")}</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {tcat(c)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("colStatus")}
          value={status}
          onChange={(e) => setStatus(e.target.value as ShownStatus | "")}
          className="w-auto"
        >
          <option value="">{t("allStatuses")}</option>
          {[...EXPENSE_STATUSES, "OVERDUE" as const].map((st) => (
            <option key={st} value={st}>
              {tstatus(st)}
            </option>
          ))}
        </NativeSelect>
        {departments.length > 0 && (
          <NativeSelect
            aria-label={t("fDepartment")}
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="w-auto"
          >
            <option value="">{t("allDepartments")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {projects.length > 0 && (
          <NativeSelect aria-label={t("fProject")} value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-auto">
            <option value="">{t("allProjects")}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </div>
      {supplierLabel && (
        <div>
          <FilterChip
            label={t("filterSupplier", { name: supplierLabel })}
            clearLabel={t("clearFilter", { name: supplierLabel })}
            onClear={() => setSupplierId("")}
          />
        </div>
      )}

      {/* List */}
      {list.isPending ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : items.length === 0 ? (
        filtered || (s?.total ?? 0) > 0 ? (
          <p className="rounded-2xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{t("noMatch")}</p>
        ) : (
          <div className="flex flex-col items-center rounded-2xl border border-dashed px-4 py-14 text-center">
            <span className="flex size-10 items-center justify-center rounded-2xl border border-line bg-sun text-ink">
              <Receipt className="size-5" />
            </span>
            <h2 className="mt-4 font-semibold">{t("empty")}</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{t("emptyBody")}</p>
            {canEdit && (
              <Button className="mt-5" onClick={() => setEditing("new")}>
                <Plus /> {t("add")}
              </Button>
            )}
          </div>
        )
      ) : (
        <div className="space-y-2">
          {!!dups.data?.length && (
            <section aria-labelledby="dups-h" className="panel border-warning/40 p-4">
              <h2 id="dups-h" className="flex items-center gap-2 text-sm font-semibold">
                <CopyCheck className="size-4 text-warning" aria-hidden /> {t("dupsTitle", { count: dups.data.length })}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{t("dupsIntro")}</p>
              <ul className="mt-3 space-y-2">
                {dups.data.slice(0, 5).map((group) => (
                  <li key={group.map((e) => e.id).join()} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-card px-3 py-2 text-sm">
                    <div className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1">
                      {group.map((e) => (
                        <button key={e.id} type="button" onClick={() => setViewing(e.id)} className="min-w-0 text-left hover:underline">
                          <span className="font-medium [overflow-wrap:anywhere]">{e.description}</span>{" "}
                          <span className="num text-xs text-muted-foreground">
                            {f.day(e.expenseDate)} · {f.money(e.amount, e.currency, { cents: true })}
                          </span>
                        </button>
                      ))}
                    </div>
                    {canEdit && (
                      <Button size="sm" variant="ghost" disabled={notDuplicate.isPending} onClick={() => notDuplicate.mutate({ ids: group.map((e) => e.id) })}>
                        {t("notDuplicate")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-xs text-muted-foreground">
            {t("periodTotal", { count: items.length, total: f.money(periodTotal, mainCurrency) })}
          </p>
          <ExpenseTable
            items={items}
            canEdit={canEdit}
            canEditRow={(e) => canEditExpense(e.createdById)}
            canDelete={canDelete}
            onOpen={(e) => setViewing(e.id)}
            onEdit={setEditing}
            onMarkPaid={(e) => markPaid.mutate({ id: e.id })}
            onDelete={(e) => remove.mutate({ id: e.id })}
          />
        </div>
      )}

      <ExpenseDetail
        expense={viewed}
        canEdit={!!viewed && canEdit && canEditExpense(viewed.createdById)}
        onClose={() => setViewing(null)}
        onEdit={(e) => (setViewing(null), setEditing(e))}
        onMarkPaid={(e) => markPaid.mutate({ id: e.id })}
        busy={markPaid.isPending}
      />

      <Sheet open={editing !== null} onOpenChange={(open) => !open && (setEditing(null), setPrefill(null))}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? (prefill ? t("einvoiceTitle") : t("newTitle")) : t("editTitle")}</SheetTitle>
            <SheetDescription>{prefill ? t("einvoiceIntro") : t("formIntro")}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing !== null && (
              <ExpenseForm
                key={editing === "new" ? `new:${prefill?.invoiceNumber ?? ""}:${prefill?.amount ?? ""}` : editing.id}
                canManageDepartments={canDelete}
                initial={editing === "new" ? undefined : editing}
                prefill={editing === "new" ? (prefill ?? undefined) : undefined}
                pending={create.isPending || update.isPending}
                onSubmit={submit}
                onCancel={() => setEditing(null)}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      {bulk && (
        <EInvoiceBulk
          files={bulk}
          onClose={() => setBulk(null)}
          onDone={(created) => {
            if (created > 0) refresh();
          }}
        />
      )}
    </div>
  );
}

function FilterChip({ label, clearLabel, onClear }: { label: string; clearLabel: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-card py-0.5 pr-1 pl-3 text-sm">
      {label}
      <button
        type="button"
        onClick={onClear}
        aria-label={clearLabel}
        className="rounded-full p-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <X className="size-3.5" />
      </button>
    </span>
  );
}

function Stat({
  label,
  value,
  danger,
  children,
}: {
  label: string;
  value: string;
  danger?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 bg-card p-3 sm:p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("figure mt-1 text-2xl font-medium break-words sm:text-[1.7rem]", danger && "text-danger")}>{value}</dd>
      {children ? <dd className="mt-1 text-xs text-muted-foreground">{children}</dd> : null}
    </div>
  );
}
