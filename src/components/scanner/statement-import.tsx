"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { CYCLE_SHORT, formatDate, formatMoney } from "@/lib/formatters";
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
          `${r.imported.length} added for review.${r.skipped.length ? ` ${r.skipped.length} already tracked.` : ""}`,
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
        toast.error(data.error ?? "Couldn't read that statement.");
      } else {
        const found = data as Result;
        setResult(found);
        setPicked(new Set(found.found.filter((f) => f.confidence >= 0.7).map((f) => f.key)));
        if (!found.found.length) toast.info(`Read ${found.charges} charges: nothing that repeats like a subscription.`);
      }
    } catch {
      toast.error("Upload failed. Check your connection.");
    }
    setReading(false);
    if (input.current) input.current.value = "";
  }

  if (status.data && !status.data.canImport) {
    return (
      <UpgradePrompt
        feature="bankStatements"
        compact
        pitch="Upload a bank or card statement and SpendPilot finds the charges that repeat, including tools nobody expensed."
      />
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
          <p className="font-medium">Upload a statement</p>
          <p className="mt-1 text-sm text-muted-foreground">
            A CSV export from your bank or card{status.data?.pdf ? ", or the PDF" : ""}. It&apos;s read and thrown away,
            never stored.
          </p>
        </div>
        <Button disabled={!canEdit || reading} onClick={() => input.current?.click()}>
          {reading ? (
            <>
              <Loader2 className="animate-spin" /> Reading…
            </>
          ) : (
            "Choose a file"
          )}
        </Button>
        <input
          ref={input}
          type="file"
          accept={status.data?.pdf ? ".csv,text/csv,text/plain,application/pdf" : ".csv,text/csv,text/plain"}
          className="sr-only"
          aria-label="Upload a bank statement"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </div>

      {result && (
        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
            <p className="text-sm font-medium">
              {result.found.length} repeating charge{result.found.length === 1 ? "" : "s"} in {result.charges} lines
            </p>
            <p className="text-xs text-muted-foreground">
              {result.skipped > 0 && `${result.skipped} lines unreadable · `}
              {result.alreadyTracked.length > 0 && `${result.alreadyTracked.length} already tracked · `}
              {result.readBy === "claude" ? "read by Claude" : "read from the CSV"}
            </p>
          </div>

          {result.found.length > 0 && (
            <>
              <ul className="divide-y">
                {result.found.map((f) => (
                  <li key={f.key} className="flex items-center gap-3 px-4 py-3">
                    <input
                      type="checkbox"
                      id={`cand-${f.key}`}
                      checked={picked.has(f.key)}
                      onChange={() => toggle(f.key)}
                      disabled={!canEdit}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <label htmlFor={`cand-${f.key}`} className="min-w-0 flex-1 cursor-pointer">
                      <span className="block truncate text-sm font-medium">{f.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {f.occurrences} charges · last {formatDate(f.lastCharge)} · &ldquo;{f.statementText}&rdquo;
                      </span>
                    </label>
                    <span className="num shrink-0 text-right text-sm">
                      {formatMoney(f.amount, result.currency, { cents: true })}
                      <span className="text-muted-foreground">{CYCLE_SHORT[f.billingCycle] ?? ""}</span>
                      <span className={cn("block text-xs", f.confidence >= 0.7 ? "text-muted-foreground" : "text-warning")}>
                        {Math.round(f.confidence * 100)}% sure{f.varying ? " · varies" : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  {picked.size} selected. They land as &ldquo;waiting for review&rdquo;, in {result.currency}
                  {result.currencyKnown ? "" : " (the file didn't say, change it if that's wrong)"}.
                </p>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setResult(null)}>
                    Discard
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
                    Add {picked.size || ""} for review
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
