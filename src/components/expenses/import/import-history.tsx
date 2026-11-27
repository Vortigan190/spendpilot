"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";

export function ImportHistory({ canEdit, onUndone }: { canEdit: boolean; onUndone?: () => void }) {
  const trpc = useTRPC();
  const t = useTranslations("imports");
  const f = useFormat();
  const queryClient = useQueryClient();
  const list = useQuery(trpc.expenseImport.list.queryOptions());
  const { org, canManage } = useOrganization();
  // Whoever ran an import can undo it; managers can undo any.
  const canUndo = (createdById: string | null) => canEdit && (canManage || createdById === org?.me.id);
  const [confirming, setConfirming] = useState<string | null>(null);
  const undo = useMutation(
    trpc.expenseImport.undo.mutationOptions({
      onSuccess: ({ removed }) => {
        toast.success(t("undone", { count: removed }));
        setConfirming(null);
        queryClient.invalidateQueries(trpc.expenseImport.pathFilter());
        queryClient.invalidateQueries(trpc.expense.pathFilter());
        onUndone?.();
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  const rows = list.data ?? [];
  return (
    <section aria-labelledby="history-h" className="space-y-3">
      <h2 id="history-h" className="text-sm font-semibold">
        {t("history")}
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{list.isPending ? "…" : t("noHistory")}</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.fileName}</p>
                <p className="text-xs text-muted-foreground">
                  {t("historyRow", { imported: r.importedRows, total: r.totalRows, date: f.day(r.createdAt, true) })}
                  {r.createdBy && <> · {t("by", { name: r.createdBy })}</>}
                </p>
              </div>
              {r.undoneAt ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{t("undoneTag")}</span>
              ) : confirming === r.id ? (
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <p className="min-w-0 flex-1 text-sm">{t("undoConfirm", { count: r.importedRows })}</p>
                  <Button size="sm" variant="destructive" disabled={undo.isPending} onClick={() => undo.mutate({ id: r.id })}>
                    {t("undoYes")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>
                    {t("cancel")}
                  </Button>
                </div>
              ) : (
                canUndo(r.createdById) && (
                  <Button size="sm" variant="outline" onClick={() => setConfirming(r.id)}>
                    <Undo2 /> {t("undo")}
                  </Button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
