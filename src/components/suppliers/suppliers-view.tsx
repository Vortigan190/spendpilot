"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Archive, ArchiveRestore, Building2, ListFilter, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { formatVat } from "@/lib/vat";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { SupplierForm, type SupplierFormValues, type SupplierInitial } from "./supplier-form";

export function SuppliersView() {
  const trpc = useTRPC();
  const t = useTranslations("suppliers");
  const f = useFormat();
  const queryClient = useQueryClient();
  // Managers run suppliers; deleting one (only without expenses) is for admins.
  const { org, canManage: canEdit, isAdmin } = useOrganization();
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<SupplierInitial | "new" | null>(null);

  const list = useQuery(trpc.supplier.list.queryOptions({ archived }));
  const refresh = () => {
    queryClient.invalidateQueries(trpc.supplier.pathFilter());
    queryClient.invalidateQueries(trpc.expense.pathFilter());
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const done = (msg: string) => () => {
    toast.success(msg);
    setEditing(null);
    refresh();
  };
  const create = useMutation(trpc.supplier.create.mutationOptions({ onSuccess: done(t("created")), onError }));
  const update = useMutation(trpc.supplier.update.mutationOptions({ onSuccess: done(t("saved")), onError }));
  const setArchivedM = useMutation(
    trpc.supplier.setArchived.mutationOptions({
      onSuccess: (_r, v) => done(v.archived ? t("archived") : t("unarchived"))(),
      onError,
    }),
  );
  const remove = useMutation(trpc.supplier.remove.mutationOptions({ onSuccess: done(t("deleted")), onError }));

  function submit(values: SupplierFormValues) {
    if (editing && editing !== "new" && editing.id) update.mutate({ ...values, id: editing.id });
    else create.mutate(values);
  }

  const data = list.data;
  const needle = q.trim().toLowerCase();
  const rows = (data?.suppliers ?? []).filter((s) => {
    if (!needle) return true;
    const hay = [s.name, s.legalName, s.vatNumber, s.email].filter(Boolean).join(" ").toLowerCase();
    // "IT 0015…" or "0015 9560…": spaces don't matter for VAT numbers.
    return hay.includes(needle) || hay.replace(/\s/g, "").includes(needle.replace(/\s/g, ""));
  });
  const limit = data?.usage.limit ?? null;
  const full = limit !== null && (data?.usage.active ?? 0) >= limit;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {canEdit && (
          <Button onClick={() => setEditing("new")} disabled={full}>
            <Plus /> {t("add")}
          </Button>
        )}
      </div>

      {!canEdit && org && <p className="rounded-xl border bg-muted px-4 py-3 text-sm">{t("viewerNote")}</p>}
      {canEdit && full && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          {t("limitReached", { limit: limit! })}{" "}
          <Link href="/settings/billing" className="font-medium underline-offset-4 hover:underline">
            {t("seePlans")}
          </Link>
          .
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="pl-8" />
        </div>
        <div role="group" className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
          {[false, true].map((a) => (
            <button
              key={String(a)}
              type="button"
              aria-pressed={archived === a}
              onClick={() => setArchived(a)}
              className={cn(
                "rounded-md px-3 py-1 text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                archived === a && "bg-muted font-medium text-foreground",
              )}
            >
              {a ? t("showArchived") : t("showActive")}
            </button>
          ))}
        </div>
      </div>

      {list.isPending ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : !data ? (
        <p className="text-sm text-danger">{t("loadError")}</p>
      ) : rows.length === 0 ? (
        needle ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{t("noMatch")}</p>
        ) : archived ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{t("emptyArchived")}</p>
        ) : (
          <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
            <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Building2 className="size-5" />
            </span>
            <h2 className="mt-4 font-semibold">{t("empty")}</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{t("emptyBody")}</p>
          </div>
        )
      ) : (
        <div className="overflow-hidden panel">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-left text-[10.5px] tracking-[0.07em] text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-medium sm:px-4">
                  {t("colSupplier")}
                </th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">
                  {t("colVat")}
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap sm:px-4">
                  {t("colThisYear")}
                </th>
                <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">
                  {t("colExpenses")}
                </th>
                <th scope="col" className="w-10 px-2">
                  <span className="sr-only">{t("edit")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((s) => {
                const contact = [s.email, s.phone].filter(Boolean).join(" · ");
                return (
                  <tr key={s.id} className="align-top">
                    <td className="w-full max-w-0 px-3 py-3 sm:px-4">
                      <p className="truncate font-medium">{s.name}</p>
                      {s.legalName && s.legalName !== s.name && <p className="truncate text-xs text-muted-foreground">{s.legalName}</p>}
                      {contact && <p className="mt-0.5 truncate text-xs text-muted-foreground">{contact}</p>}
                      {s.vatNumber && <p className="num mt-0.5 text-xs text-muted-foreground md:hidden">{formatVat(s.vatNumber)}</p>}
                      <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">{t("expenseCount", { count: s.expenses })}</p>
                    </td>
                    <td className="num hidden px-4 py-3 whitespace-nowrap text-muted-foreground md:table-cell">
                      {s.vatNumber ? formatVat(s.vatNumber) : "—"}
                    </td>
                    <td className="num px-3 py-3 text-right font-medium whitespace-nowrap sm:px-4">
                      {s.thisYear.length ? s.thisYear.map((y) => f.money(y.total, y.currency)).join(" + ") : "—"}
                    </td>
                    <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                      {s.expenses ? (
                        <>
                          <Link href={`/expenses?supplier=${s.id}`} className="hover:text-foreground hover:underline">
                            {t("expenseCount", { count: s.expenses })}
                          </Link>
                          {s.lastExpense && <p className="text-xs">{t("lastExpense", { date: f.day(s.lastExpense) })}</p>}
                        </>
                      ) : (
                        t("noExpenses")
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("actionsFor", { name: s.name })} />}>
                          <MoreHorizontal />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {s.expenses > 0 && (
                            <DropdownMenuItem render={<Link href={`/expenses?supplier=${s.id}`} />}>
                              <ListFilter /> {t("seeExpenses")}
                            </DropdownMenuItem>
                          )}
                          {canEdit && (
                            <DropdownMenuItem onClick={() => setEditing(s)}>
                              <Pencil /> {t("edit")}
                            </DropdownMenuItem>
                          )}
                          {canEdit && (
                            <DropdownMenuItem onClick={() => setArchivedM.mutate({ id: s.id, archived: !archived })}>
                              {archived ? <ArchiveRestore /> : <Archive />} {archived ? t("unarchive") : t("archive")}
                            </DropdownMenuItem>
                          )}
                          {isAdmin && s.expenses === 0 && (
                            <DropdownMenuItem variant="destructive" onClick={() => remove.mutate({ id: s.id })}>
                              <Trash2 /> {t("delete")}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && (
        <p className="text-xs text-muted-foreground">
          {limit !== null && <>{t("usage", { active: data.usage.active, limit })} · </>}
          {t("autoNote")}
        </p>
      )}

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? t("newTitle") : t("editTitle")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing !== null && (
              <SupplierForm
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
