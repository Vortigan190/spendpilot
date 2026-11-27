"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useTRPC } from "@/trpc/client";

export function DepartmentsView() {
  const trpc = useTRPC();
  const t = useTranslations("departments");
  const queryClient = useQueryClient();
  const { org } = useOrganization();
  const isAdmin = org?.me.role === "OWNER" || org?.me.role === "ADMIN";
  const list = useQuery(trpc.department.list.queryOptions());
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries(trpc.department.pathFilter());
    queryClient.invalidateQueries(trpc.expense.pathFilter());
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const create = useMutation(
    trpc.department.create.mutationOptions({
      onSuccess: () => (toast.success(t("added")), setName(""), refresh()),
      onError,
    }),
  );
  const rename = useMutation(
    trpc.department.rename.mutationOptions({
      onSuccess: () => (toast.success(t("renamed")), setRenaming(null), refresh()),
      onError,
    }),
  );
  const remove = useMutation(
    trpc.department.remove.mutationOptions({
      onSuccess: () => (toast.success(t("deleted")), setConfirming(null), refresh()),
      onError,
    }),
  );

  const items = list.data ?? [];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {isAdmin ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) create.mutate({ name: name.trim() });
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("newPh")}
            aria-label={t("newLabel")}
            maxLength={60}
          />
          <Button type="submit" disabled={!name.trim() || create.isPending}>
            <Plus /> {t("add")}
          </Button>
        </form>
      ) : (
        org && <p className="rounded-xl border bg-muted px-4 py-3 text-sm">{t("adminOnly")}</p>
      )}

      {list.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y panel">
          {items.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              {renaming?.id === d.id ? (
                <form
                  className="flex min-w-0 flex-1 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (renaming.name.trim()) rename.mutate({ id: d.id, name: renaming.name.trim() });
                  }}
                >
                  <Input
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: d.id, name: e.target.value })}
                    aria-label={t("renameOne", { name: d.name })}
                    maxLength={60}
                    autoFocus
                  />
                  <Button type="submit" size="sm" disabled={rename.isPending}>
                    {t("save")}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setRenaming(null)}>
                    {t("cancel")}
                  </Button>
                </form>
              ) : confirming === d.id ? (
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 text-sm">
                    {t("confirmDelete", { name: d.name, count: d.expenses })}
                    {d.budgets > 0 && <> {t("confirmDeleteBudgets", { count: d.budgets })}</>}
                  </p>
                  <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: d.id })}>
                    {t("delete")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>
                    {t("cancel")}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{d.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.expenses > 0 ? (
                        <Link href={`/expenses?department=${d.id}`} className="hover:text-foreground hover:underline">
                          {t("expenseCount", { count: d.expenses })}
                        </Link>
                      ) : (
                        t("expenseCount", { count: 0 })
                      )}
                    </p>
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("renameOne", { name: d.name })}
                        onClick={() => setRenaming({ id: d.id, name: d.name })}
                      >
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={t("deleteOne", { name: d.name })} onClick={() => setConfirming(d.id)}>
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
