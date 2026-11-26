"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

interface Found {
  key: string;
  name: string;
  statementText: string;
  amount: number;
  billingCycle: string;
  occurrences: number;
  lastCharge: string;
  nextRenewal: string | null;
  confidence: number;
  varying: boolean;
}

interface Result {
  charges: number;
  skipped: number;
  readBy: "csv" | "claude";
  currency: string;
  currencyKnown: boolean;
  found: Found[];
  alreadyTracked: string[];
}

/**
 * Upload a bank or card statement, see the charges that repeat, pick the
 * ones that are subscriptions. Nothing is saved until the person imports:
 * the file itself is read and thrown away.
 */
export function StatementImport({ canEdit }: { canEdit: boolean }) {
  const trpc = useTRPC();
  const t = useTranslations("statement");
  const tcs = useTranslations("cycleShort");
  const f = useFormat();
  const queryClient = useQueryClient();
  const status = useQuery(trpc.statement.status.queryOptions());
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const importFound = useMutation(
    trpc.statement.importFound.mutationOptions({
      onSuccess: (r) => {
        toast.success(
          r.skipped.length
            ? t("importedSkipped", { imported: r.imported.length, skipped: r.skipped.length })
            : t("imported", { imported: r.imported.length }),
        );
        setResult(null);
        setPicked(new Set());
        queryClient.invalidateQueries();
      },
      onError: (e: { message: string }) => toast.error(e.message),
    }),
  );

  async function upload(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setResult(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/statements", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? t("readFailed"));
      } else {
        const found = data as Result;
        setResult(found);
        setPicked(new Set(found.found.filter((f) => f.confidence >= 0.7).map((f) => f.key)));
        if (!found.found.length) toast.info(t("nothingRepeats", { count: found.charges }));
      }
    } catch {
      toast.error(t("uploadFailed"));
    }
    setReading(false);
    if (input.current) input.current.value = "";
  }

  if (status.data && !status.data.canImport) {
    return (
      <UpgradePrompt feature="bankStatements" compact pitch={t("lockedPitch")} />
    );
  }

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <FileSpreadsheet className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t("uploadTitle")}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {status.data?.pdf ? t("uploadBodyPdf") : t("uploadBody")}
          </p>
        </div>
        <Button disabled={!canEdit || reading} onClick={() => input.current?.click()}>
          {reading ? (
            <>
              <Loader2 className="animate-spin" /> {t("reading")}
            </>
          ) : (
            t("chooseFile")
          )}
        </Button>
        <input
          ref={input}
          type="file"
          accept={status.data?.pdf ? ".csv,text/csv,text/plain,application/pdf" : ".csv,text/csv,text/plain"}
          className="sr-only"
          aria-label={t("uploadAria")}
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </div>

      {result && (
        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
            <p className="text-sm font-medium">{t("resultCount", { found: result.found.length, lines: result.charges })}</p>
            <p className="text-xs text-muted-foreground">
              {result.skipped > 0 && `${t("unreadable", { count: result.skipped })} · `}
              {result.alreadyTracked.length > 0 && `${t("alreadyTracked", { count: result.alreadyTracked.length })} · `}
              {result.readBy === "claude" ? t("readByClaude") : t("readFromCsv")}
            </p>
          </div>

          {result.found.length > 0 && (
            <>
              <ul className="divide-y">
                {result.found.map((found) => (
                  <li key={found.key} className="flex items-center gap-3 px-4 py-3">
                    <input
                      type="checkbox"
                      id={`cand-${found.key}`}
                      checked={picked.has(found.key)}
                      onChange={() => toggle(found.key)}
                      disabled={!canEdit}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <label htmlFor={`cand-${found.key}`} className="min-w-0 flex-1 cursor-pointer">
                      <span className="block truncate text-sm font-medium">{found.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {t("charges", {
                          count: found.occurrences,
                          date: f.day(found.lastCharge),
                          text: found.statementText,
                        })}
                      </span>
                    </label>
                    <span className="num shrink-0 text-right text-sm">
                      {f.money(found.amount, result.currency, { cents: true })}
                      <span className="text-muted-foreground">{tcs.has(found.billingCycle) ? tcs(found.billingCycle) : ""}</span>
                      <span
                        className={cn("block text-xs", found.confidence >= 0.7 ? "text-muted-foreground" : "text-warning")}
                      >
                        {t("sure", { percent: Math.round(found.confidence * 100) })}
                      {found.varying ? ` · ${t("varies")}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  {result.currencyKnown
                    ? t("pickedNote", { count: picked.size, currency: result.currency })
                    : t("pickedNoteUnknown", { count: picked.size, currency: result.currency })}
                </p>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setResult(null)}>
                    {t("discard")}
                  </Button>
                  <Button
                    size="sm"
                    disabled={!canEdit || !picked.size || importFound.isPending}
                    onClick={() =>
                      importFound.mutate({
                        candidates: result.found
                          .filter((f) => picked.has(f.key))
                          .map((f) => ({
                            name: f.name,
                            statementText: f.statementText,
                            amount: f.amount,
                            currency: result.currency,
                            billingCycle: f.billingCycle as "MONTHLY",
                            nextRenewal: f.nextRenewal ? new Date(f.nextRenewal) : null,
                            lastCharge: new Date(f.lastCharge),
                            confidence: f.confidence,
                          })),
                      })
                    }
                  >
                    {t("addForReview", { count: picked.size })}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
