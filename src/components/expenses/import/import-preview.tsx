"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/router";
import type { inferRouterOutputs } from "@trpc/server";

export type Preview = inferRouterOutputs<AppRouter>["expenseImport"]["preview"];
type Row = Preview["rows"][number];

const SHOWN = 300;

/** A row needs a look: it has an error, a warning, or may be a duplicate. */
const needsLook = (r: Row) => r.errors.length > 0 || r.warnings.length > 0 || !!r.duplicate;

export function ImportPreview({
  preview,
  selected,
  onToggle,
  onToggleAll,
}: {
  preview: Preview;
  selected: Set<number>;
  onToggle: (line: number, on: boolean) => void;
  onToggleAll: (on: boolean) => void;
}) {
  const t = useTranslations("imports");
  const tcat = useTranslations("expenseCategory");
  const f = useFormat();
  const [onlyProblems, setOnlyProblems] = useState(false);
  const rows = onlyProblems ? preview.rows.filter(needsLook) : preview.rows;
  const importable = preview.rows.filter((r) => r.canImport);
  const allOn = importable.length > 0 && importable.every((r) => selected.has(r.line));
  const c = preview.counts;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Chip tone="ok">{t("countReady", { count: c.ready })}</Chip>
        {c.errors > 0 && <Chip tone="danger">{t("countErrors", { count: c.errors })}</Chip>}
        {c.duplicates > 0 && <Chip tone="warn">{t("countDuplicates", { count: c.duplicates })}</Chip>}
        {c.skipped > 0 && <Chip tone="muted">{t("countSkipped", { count: c.skipped })}</Chip>}
        <label className="ml-auto inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={onlyProblems} onCheckedChange={(v) => setOnlyProblems(!!v)} />
          {t("onlyProblems")}
        </label>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-10 px-3 py-2.5">
                <Checkbox checked={allOn} onCheckedChange={(v) => onToggleAll(!!v)} aria-label={t("selectAll")} />
              </th>
              <th scope="col" className="hidden px-2 py-2.5 font-medium sm:table-cell">
                {t("colLine")}
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("colExpense")}
              </th>
              <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">
                {t("colCategory")}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {t("colAmount")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.slice(0, SHOWN).map((r) => {
              const d = r.draft;
              const notes = [
                ...r.errors.map((e) => ({ tone: "danger" as const, text: t(`err_${e}`) })),
                ...(r.duplicate ? [{ tone: "warn" as const, text: t(`dup_${r.duplicate}`) }] : []),
                ...r.warnings.map((w) => ({ tone: w === "income" ? ("muted" as const) : ("warn" as const), text: t(`warn_${w}`) })),
              ];
              return (
                <tr key={r.line} className={cn("align-top", !r.canImport && "bg-muted/30 text-muted-foreground")}>
                  <td className="px-3 py-2.5">
                    <Checkbox
                      checked={selected.has(r.line)}
                      disabled={!r.canImport}
                      onCheckedChange={(v) => onToggle(r.line, !!v)}
                      aria-label={t("selectRow", { line: r.line })}
                    />
                  </td>
                  <td className="num hidden px-2 py-2.5 text-xs text-muted-foreground sm:table-cell">{r.line}</td>
                  <td className="w-full max-w-0 px-3 py-2.5">
                    <p className="truncate font-medium">{d?.description ?? "—"}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[d ? f.day(d.expenseDate, true) : null, d?.supplierName, d ? tcat(d.category) : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {notes.length > 0 && (
                      <p className="mt-1 flex flex-wrap gap-1">
                        {notes.map((n, i) => (
                          <Chip key={i} tone={n.tone}>
                            {n.text}
                          </Chip>
                        ))}
                      </p>
                    )}
                  </td>
                  <td className="hidden px-3 py-2.5 text-muted-foreground md:table-cell">{d ? tcat(d.category) : "—"}</td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap">
                    {d ? f.money(d.amount, d.currency, { cents: true }) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && <p className="text-xs text-muted-foreground">{t("moreRows", { shown: SHOWN, total: rows.length })}</p>}
    </div>
  );
}

const TONE = {
  ok: "bg-success/15 text-emerald-800 dark:text-success",
  warn: "bg-warning/15 text-amber-800 dark:text-warning",
  danger: "bg-danger/15 text-danger",
  muted: "bg-muted text-muted-foreground",
};

function Chip({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) {
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", TONE[tone])}>{children}</span>;
}
