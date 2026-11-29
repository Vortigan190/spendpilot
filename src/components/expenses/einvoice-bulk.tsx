"use client";

// A batch of e-invoices dropped in one go: each file is read on the server and
// becomes an expense, and this dialog reports what happened to every one.
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";
import { cn } from "@/lib/utils";

/** Files sent per request: well under the request-size cap even at 5 MB each. */
const CHUNK = 10;

export interface BulkFile {
  fileName: string;
  base64: string;
}

type Outcome =
  | { fileName: string; ok: true; description: string; amount: number; currency: string }
  | { fileName: string; ok: false; reason: string };

const KNOWN_REASONS = new Set(["creditNote", "other", "duplicate", "limit", "unreadable", "notFatturaPA", "tooBig"]);

/** Runs the import as soon as it opens; `onDone` says how many expenses were created. */
export function EInvoiceBulk({ files, onClose, onDone }: { files: BulkFile[]; onClose: () => void; onDone: (created: number) => void }) {
  const trpc = useTRPC();
  const t = useTranslations("expenses");
  const f = useFormat();
  const [results, setResults] = useState<Outcome[]>([]);
  const [running, setRunning] = useState(true);
  const started = useRef(false);
  const importBatch = useMutation(trpc.expense.importEInvoices.mutationOptions());

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      let created = 0;
      for (let i = 0; i < files.length; i += CHUNK) {
        const chunk = files.slice(i, i + CHUNK);
        try {
          const res = await importBatch.mutateAsync({ files: chunk });
          created += res.created;
          setResults((r) => [...r, ...(res.results as Outcome[])]);
        } catch {
          // The whole request failed (size, network): every file in it is reported, none silently lost.
          setResults((r) => [...r, ...chunk.map((c) => ({ fileName: c.fileName, ok: false as const, reason: "requestFailed" }))]);
        }
      }
      setRunning(false);
      onDone(created);
    })();
  }, [files, importBatch, onDone]);

  const created = results.filter((r) => r.ok).length;
  const reasonText = (reason: string) => (KNOWN_REASONS.has(reason) ? t(`bulkReason_${reason}`) : t("bulkReason_requestFailed"));

  return (
    <Dialog open onOpenChange={(open) => !open && !running && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("bulkTitle", { count: files.length })}</DialogTitle>
          <DialogDescription>
            {running ? t("bulkRunning", { done: results.length, count: files.length }) : t("bulkDone", { created, count: files.length })}
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y text-sm">
          {results.map((r) => (
            <li key={r.fileName} className="flex items-start gap-2.5 py-2">
              {r.ok ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.fileName}</span>
                <span className={cn("block text-xs", r.ok ? "text-muted-foreground" : "text-warning")}>
                  {r.ok ? `${r.description} · ${f.money(r.amount, r.currency, { cents: true })}` : reasonText(r.reason)}
                </span>
              </span>
            </li>
          ))}
          {running && <li className="py-2 text-xs text-muted-foreground">{t("bulkReading")}</li>}
        </ul>
        <div className="flex justify-end">
          <Button variant="outline" disabled={running} onClick={onClose}>
            {t("bulkClose")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
