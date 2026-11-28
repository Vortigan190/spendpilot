"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

/** Projects and clients that expenses are booked to, with what each has cost so far. */
export function ProjectsView() {
  const trpc = useTRPC();
  const t = useTranslations("projects");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { org, canManage } = useOrganization();
  const list = useQuery(trpc.project.list.queryOptions());
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; client: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries(trpc.project.pathFilter());
    queryClient.invalidateQueries(trpc.expense.pathFilter());
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const create = useMutation(
    trpc.project.create.mutationOptions({ onSuccess: () => (toast.success(t("added")), setName(""), setClient(""), refresh()), onError }),
  );
  const update = useMutation(trpc.project.update.mutationOptions({ onSuccess: () => (toast.success(t("saved")), setEditing(null), refresh()), onError }));
  const setClosed = useMutation(
    trpc.project.setClosed.mutationOptions({ onSuccess: (_r, v) => (toast.success(v.closed ? t("closed") : t("reopened")), refresh()), onError }),
  );
  const remove = useMutation(trpc.project.remove.mutationOptions({ onSuccess: () => (toast.success(t("deleted")), setConfirming(null), refresh()), onError }));

  const items = list.data ?? [];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {canManage ? (
        <form
          className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create.mutate({ name: name.trim(), client: client.trim() || null });
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePh")} aria-label={t("nameLabel")} maxLength={80} />
          <Input value={client} onChange={(e) => setClient(e.target.value)} placeholder={t("clientPh")} aria-label={t("clientLabel")} maxLength={80} />
          <Button type="submit" disabled={!name.trim() || create.isPending}>
            <Plus /> {t("add")}
          </Button>
        </form>
      ) : (
        org && <p className="rounded-xl border bg-muted px-4 py-3 text-sm">{t("managerOnly")}</p>
      )}

      {list.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-pretty text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y panel">
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              {editing?.id === p.id ? (
                <form
                  className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_auto]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editing.name.trim()) update.mutate({ id: p.id, name: editing.name.trim(), client: editing.client.trim() || null });
                  }}
                >
                  <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} aria-label={t("nameLabel")} maxLength={80} autoFocus />
                  <Input value={editing.client} onChange={(e) => setEditing({ ...editing, client: e.target.value })} placeholder={t("clientPh")} aria-label={t("clientLabel")} maxLength={80} />
                  <Button type="submit" size="sm" disabled={update.isPending}>
                    {t("save")}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>
                    {t("cancel")}
                  </Button>
                </form>
              ) : confirming === p.id ? (
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 text-sm">{t("confirmDelete", { name: p.name, count: p.expenses })}</p>
                  <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: p.id })}>
                    {t("delete")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>
                    {t("cancel")}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className={cn("flex flex-wrap items-center gap-2 font-medium", p.closedAt && "text-muted-foreground")}>
                      <span className="[overflow-wrap:anywhere]">{p.name}</span>
                      {p.closedAt && <span className="stamp bg-muted text-muted-foreground">{t("closedTag")}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        p.client,
                        p.expenses > 0 ? null : t("expenseCount", { count: 0 }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      {p.expenses > 0 && (
                        <>
                          {p.client && " · "}
                          <Link href={`/expenses?project=${p.id}`} className="hover:text-foreground hover:underline">
                            {t("expenseCount", { count: p.expenses })}
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <p className="num text-right text-sm font-medium">
                    {p.totals.length === 0
                      ? "—"
                      : p.totals.map((x) => (
                          <span key={x.currency} className="block">
                            {f.money(x.total, x.currency)}
                          </span>
                        ))}
                  </p>
                  {canManage && (
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" aria-label={t("editOne", { name: p.name })} onClick={() => setEditing({ id: p.id, name: p.name, client: p.client ?? "" })}>
                        <Pencil />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t(p.closedAt ? "reopenOne" : "closeOne", { name: p.name })}
                        disabled={setClosed.isPending}
                        onClick={() => setClosed.mutate({ id: p.id, closed: !p.closedAt })}
                      >
                        {p.closedAt ? <ArchiveRestore /> : <Archive />}
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={t("deleteOne", { name: p.name })} onClick={() => setConfirming(p.id)}>
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
