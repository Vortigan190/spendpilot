"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, FileText, MoreHorizontal, Paperclip, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/router";
import { useTRPC } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { attachFile, fileUrl } from "./attach-file";
import { QuoteForm, type QuoteFormValues } from "./quote-form";

type Group = inferRouterOutputs<AppRouter>["quote"]["list"]["groups"][number];
type Quote = Group["quotes"][number];

const TONE: Record<Quote["shown"], string> = {
  PENDING: "bg-warning/15 text-amber-800 dark:text-warning",
  APPROVED: "bg-success/15 text-emerald-800 dark:text-success",
  REJECTED: "bg-muted text-muted-foreground",
  EXPIRED: "bg-muted text-muted-foreground",
};

export function QuotesTab() {
  const trpc = useTRPC();
  const t = useTranslations("quotes");
  const f = useFormat();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { org, canEdit, canManage, isAdmin, can } = useOrganization();
  const list = useQuery(trpc.quote.list.queryOptions());
  const [editing, setEditing] = useState<Quote | "new" | null>(null);
  const [deciding, setDeciding] = useState<{ quote: Quote; others: number } | null>(null);
  const [withExpense, setWithExpense] = useState(true);
  const [note, setNote] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const [attachTo, setAttachTo] = useState<string | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries(trpc.quote.pathFilter());
    queryClient.invalidateQueries(trpc.expense.pathFilter());
    queryClient.invalidateQueries(trpc.supplier.pathFilter());
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const done = (msg: string) => () => {
    toast.success(msg);
    setEditing(null);
    setDeciding(null);
    refresh();
  };
  const create = useMutation(trpc.quote.create.mutationOptions({ onSuccess: done(t("created")), onError }));
  const update = useMutation(trpc.quote.update.mutationOptions({ onSuccess: done(t("saved")), onError }));
  const remove = useMutation(trpc.quote.remove.mutationOptions({ onSuccess: done(t("deleted")), onError }));
  const decide = useMutation(
    trpc.quote.decide.mutationOptions({
      onSuccess: (r, v) => {
        setDeciding(null);
        refresh();
        if (v.decision === "REJECTED") return void toast.success(t("rejected"));
        if (r.expenseId) {
          toast.success(t("approvedExpense"), { action: { label: t("seeExpense"), onClick: () => router.push("/expenses") } });
        } else toast.success(t("approved"));
      },
      onError,
    }),
  );

  const me = org?.me.id;
  const canChange = (q: Quote) => q.status === "PENDING" && (canManage || q.createdById === me);
  const canDelete = (q: Quote) => isAdmin || canChange(q);

  function submit(v: QuoteFormValues) {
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
    const error = await attachFile("quote", attachTo, file);
    if (error === null) done(t("fileAttached"))();
    else toast.error(error || t("uploadFailed"));
  }

  const groups = list.data?.groups ?? [];
  const requests = [...new Set(groups.map((g) => g.request).filter((r): r is string => !!r))];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">{org && !canEdit ? t("viewerNote") : t("intro")}</p>
        {canEdit && (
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
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <FileText className="size-5" />
          </span>
          <h2 className="mt-4 font-semibold">{t("empty")}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {groups.map((g) => (
            <li key={g.quotes[0].id} className="overflow-hidden rounded-xl border bg-card">
              <div className="flex items-baseline justify-between gap-3 border-b bg-muted/40 px-4 py-2.5">
                <h3 className="truncate text-sm font-semibold">{g.request ?? t("single")}</h3>
                <span className="shrink-0 text-xs text-muted-foreground">{t("count", { count: g.quotes.length })}</span>
              </div>
              <ul className="divide-y">
                {g.quotes.map((q) => {
                  const open = q.shown === "PENDING";
                  const others = g.quotes.filter((x) => x.id !== q.id && x.status === "PENDING").length;
                  return (
                    <li key={q.id} className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {q.supplierName ?? q.title}
                            {g.cheapestId === q.id && (
                              <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{t("cheapest")}</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {[
                              q.supplierName ? q.title : null,
                              t("quotedOn", { date: f.day(q.quoteDate, true) }),
                              q.validUntil ? t("validUntil", { date: f.day(q.validUntil, true) }) : null,
                              q.createdBy ? t("addedBy", { name: q.createdBy }) : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <p className="num shrink-0 text-right font-semibold">{f.money(q.amount, q.currency, { cents: true })}</p>
                        {(canChange(q) || canDelete(q)) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="-mt-1 -mr-2" aria-label={t("actionsFor", { name: q.supplierName ?? q.title })} />}>
                              <MoreHorizontal />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canChange(q) && (
                                <DropdownMenuItem onClick={() => setEditing(q)}>
                                  <Pencil /> {t("edit")}
                                </DropdownMenuItem>
                              )}
                              {canChange(q) && (
                                <DropdownMenuItem onClick={() => pickFile(q.id)}>
                                  <Paperclip /> {t("attach")}
                                </DropdownMenuItem>
                              )}
                              {canDelete(q) && (
                                <DropdownMenuItem variant="destructive" onClick={() => remove.mutate({ id: q.id })}>
                                  <Trash2 /> {t("delete")}
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className={cn("rounded-full px-2 py-0.5 font-medium", TONE[q.shown])}>{t(`status_${q.shown}`)}</span>
                        {q.decidedBy && q.decidedAt && q.status !== "PENDING" && (
                          <span className="text-muted-foreground">
                            {q.otherChosen
                              ? t("otherChosen")
                              : t("decided", { status: t(`status_${q.status}`), name: q.decidedBy, date: f.day(q.decidedAt, true) })}
                          </span>
                        )}
                        {q.file && (
                          <a href={fileUrl("quote", q.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                            <Paperclip className="size-3" /> {t("openFile", { name: q.file.name })}
                          </a>
                        )}
                        {canManage && q.status === "PENDING" && (
                          <span className="ml-auto flex gap-2">
                            {open && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setWithExpense(true);
                                  setNote("");
                                  setDeciding({ quote: q, others });
                                }}
                              >
                                <Check /> {t("approve")}
                              </Button>
                            )}
                            <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: q.id, decision: "REJECTED" })}>
                              <X /> {t("reject")}
                            </Button>
                          </span>
                        )}
                      </div>
                      {q.decisionNote && <p className="mt-1 text-xs text-muted-foreground">“{q.decisionNote}”</p>}

                      {deciding?.quote.id === q.id && (
                        <div className="mt-3 space-y-3 rounded-lg bg-muted p-3 text-sm">
                          <p className="font-medium">{t("approveTitle", { name: q.supplierName ?? q.title })}</p>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={withExpense} onChange={(e) => setWithExpense(e.target.checked)} className="size-4 accent-primary" />
                            {t("createExpense")}
                          </label>
                          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("note")} aria-label={t("note")} maxLength={500} />
                          {deciding.others > 0 && g.request && <p className="text-xs text-muted-foreground">{t("othersNote", { count: deciding.others })}</p>}
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              disabled={decide.isPending}
                              onClick={() => decide.mutate({ id: q.id, decision: "APPROVED", createExpense: withExpense, note: note.trim() || null })}
                            >
                              {t("confirm")}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setDeciding(null)}>
                              {t("cancel")}
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? t("newTitle") : t("editTitle")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing !== null && (
              <QuoteForm
                key={editing === "new" ? "new" : editing.id}
                initial={editing === "new" ? undefined : editing}
                requests={requests}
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
