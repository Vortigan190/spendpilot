"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Ban, FileSignature, FileX, MoreHorizontal, Paperclip, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/router";
import { useTRPC } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { attachFile, fileUrl } from "./attach-file";
import { ContractForm, type ContractFormValues } from "./contract-form";

type Contract = inferRouterOutputs<AppRouter>["contract"]["list"][number];
type State = Contract["term"]["state"];

const TONE: Record<State, string> = {
  upcoming: "bg-muted text-muted-foreground",
  active: "bg-success/15 text-emerald-800 dark:text-success",
  renewing: "bg-warning/15 text-amber-800 dark:text-warning",
  ending: "bg-warning/15 text-amber-800 dark:text-warning",
  cancelled: "bg-accent text-accent-foreground",
  ended: "bg-muted text-muted-foreground",
};
// Most urgent first: decisions due, then running, then the rest.
const ORDER: Record<State, number> = { renewing: 0, ending: 1, active: 2, cancelled: 3, upcoming: 4, ended: 5 };
const urgency = (c: Contract) => c.term.daysToNotice ?? c.term.daysToEnd ?? 9999;

export function ContractsTab() {
  const trpc = useTRPC();
  const t = useTranslations("contracts");
  const tcat = useTranslations("expenseCategory");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { org, canManage, isAdmin, can } = useOrganization();
  const list = useQuery(trpc.contract.list.queryOptions());
  const [editing, setEditing] = useState<Contract | "new" | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [attachTo, setAttachTo] = useState<string | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries(trpc.contract.pathFilter());
    queryClient.invalidateQueries(trpc.alert.pathFilter());
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const done = (msg: string) => () => {
    toast.success(msg);
    setEditing(null);
    setConfirming(null);
    refresh();
  };
  const create = useMutation(trpc.contract.create.mutationOptions({ onSuccess: done(t("created")), onError }));
  const update = useMutation(trpc.contract.update.mutationOptions({ onSuccess: done(t("saved")), onError }));
  const remove = useMutation(trpc.contract.remove.mutationOptions({ onSuccess: done(t("deleted")), onError }));
  const removeFile = useMutation(trpc.contract.removeFile.mutationOptions({ onSuccess: done(t("fileRemoved")), onError }));
  const notice = useMutation(
    trpc.contract.setCancelled.mutationOptions({
      onSuccess: (_r, v) => done(v.cancelled ? t("noticeGiven") : t("noticeWithdrawn"))(),
      onError,
    }),
  );

  function submit(v: ContractFormValues) {
    if (editing && editing !== "new") update.mutate({ ...v, id: editing.id });
    else create.mutate(v);
  }
  function pickFile(id: string) {
    if (!can("invoiceStorage")) return toast.error(t("filesPro"));
    setAttachTo(id);
    fileInput.current?.click();
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !attachTo) return;
    const error = await attachFile("contract", attachTo, file);
    if (error === null) done(t("fileAttached"))();
    else toast.error(error || t("uploadFailed"));
  }

  const items = [...(list.data ?? [])].sort((a, b) => ORDER[a.term.state] - ORDER[b.term.state] || urgency(a) - urgency(b));
  const live = items.filter((c) => c.term.state !== "ended" && c.term.state !== "upcoming");
  const yearly = live.filter((c) => c.yearly !== null && c.currency === "EUR").reduce((s, c) => s + (c.yearly ?? 0), 0);
  const due = items.filter((c) => c.term.state === "renewing" || c.term.state === "ending").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {org && !canManage ? <p className="text-sm text-muted-foreground">{t("viewerNote")}</p> : <span />}
        {canManage && (
          <Button onClick={() => setEditing("new")}>
            <Plus /> {t("add")}
          </Button>
        )}
      </div>
      <input ref={fileInput} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} onChange={onFile} />

      {list.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : !list.data ? (
        <p className="text-sm text-danger">{t("loadError")}</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <FileSignature className="size-5" />
          </span>
          <h2 className="mt-4 font-semibold">{t("empty")}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
            {[
              [t("statActive"), String(live.length)],
              [t("statYearly"), f.money(yearly, "EUR")],
              [t("statNotice"), String(due)],
            ].map(([label, value], i) => (
              <div key={i} className="min-w-0 bg-card p-3 sm:p-4">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className={cn("num mt-1 text-lg font-semibold sm:text-2xl", i === 2 && due > 0 && "text-amber-700 dark:text-warning")}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <ul className="space-y-3">
            {items.map((c) => {
              const term = c.term;
              const renews = c.autoRenew && !c.cancelledAt;
              return (
                <li key={c.id} className="rounded-xl border bg-card p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {c.title}
                        {c.reference && <span className="font-normal text-muted-foreground"> · {c.reference}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[c.supplierName, tcat(c.category), c.departmentName].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONE[term.state])}>
                      {t(`state_${term.state}`)}
                    </span>
                    {canManage && (
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="-mt-1 -mr-2" aria-label={t("actionsFor", { name: c.title })} />}>
                          <MoreHorizontal />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setEditing(c)}>
                            <Pencil /> {t("edit")}
                          </DropdownMenuItem>
                          {c.endDate && term.state !== "ended" && (
                            <DropdownMenuItem onClick={() => notice.mutate({ id: c.id, cancelled: !c.cancelledAt })}>
                              {c.cancelledAt ? <RotateCcw /> : <Ban />} {c.cancelledAt ? t("withdrawNotice") : t("giveNotice")}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => pickFile(c.id)}>
                            <Paperclip /> {c.file ? t("replaceFile") : t("attach")}
                          </DropdownMenuItem>
                          {c.file && (
                            <DropdownMenuItem onClick={() => removeFile.mutate({ id: c.id })}>
                              <FileX /> {t("removeFile")}
                            </DropdownMenuItem>
                          )}
                          {isAdmin && (
                            <DropdownMenuItem variant="destructive" onClick={() => setConfirming(c.id)}>
                              <Trash2 /> {t("delete")}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>

                  <div className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                    <p className="num">
                      {c.amount !== null ? (
                        <>
                          {f.money(c.amount, c.currency, { cents: true })} {t(`billing_${c.billing}`)}
                          {(c.billing === "MONTHLY" || c.billing === "QUARTERLY") && c.yearly !== null && (
                            <span className="text-muted-foreground"> · {t("yearly", { amount: f.money(c.yearly, c.currency) })}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">{t("noPrice")}</span>
                      )}
                    </p>
                    <p className="text-muted-foreground sm:text-right">
                      {!term.termEnd
                        ? t("openEnded")
                        : renews
                          ? t("termEnds", { date: f.day(term.termEnd, true) })
                          : t("endsOn", { date: f.day(term.termEnd, true) })}
                    </p>
                  </div>
                  {renews && term.noticeBy && term.state !== "ended" && term.state !== "upcoming" && (
                    <p
                      className={cn(
                        "mt-1 text-sm",
                        term.daysToNotice !== null && term.daysToNotice >= 0 && term.daysToNotice <= 30
                          ? "font-medium text-amber-700 dark:text-warning"
                          : "text-muted-foreground",
                      )}
                    >
                      {term.daysToNotice !== null && term.daysToNotice < 0
                        ? t("noticePassed", { date: f.day(term.noticeBy, true) })
                        : `${t("noticeBy", { date: f.day(term.noticeBy, true) })} · ${t("daysLeft", { count: term.daysToNotice ?? 0 })}`}
                    </p>
                  )}
                  <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {renews && <span>{t("renewsFor", { months: c.renewalMonths })}</span>}
                    {term.renewals > 0 && <span>{t("renewals", { count: term.renewals })}</span>}
                    {c.ownerName && <span>{t("ownerIs", { name: c.ownerName })}</span>}
                    {c.file && (
                      <a href={fileUrl("contract", c.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                        <Paperclip className="size-3" /> {t("openFile", { name: c.file.name })}
                      </a>
                    )}
                  </p>

                  {confirming === c.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3 text-sm">
                      <p className="min-w-0 flex-1">{t("confirmDelete", { name: c.title })}</p>
                      <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: c.id })}>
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
        </>
      )}

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? t("newTitle") : t("editTitle")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing !== null && (
              <ContractForm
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
