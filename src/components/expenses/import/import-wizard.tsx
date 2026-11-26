"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowLeft, CheckCircle2, Download, FileUp } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES } from "@/server/expenses/rules";
import {
  DEFAULT_OPTIONS,
  IMPORT_FIELDS,
  REQUIRED_FIELDS,
  type ImportOptions,
  type Mapping,
} from "@/server/imports/expense-csv";
import { useTRPC } from "@/trpc/client";
import { ImportHistory } from "./import-history";
import { ImportPreview, type Preview } from "./import-preview";

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];

/** UTF-8 first; files saved by Excel in Italy are often Windows-1252, so fall back when accents break. */
async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("�") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}

export function ImportWizard() {
  const trpc = useTRPC();
  const t = useTranslations("imports");
  const tcat = useTranslations("expenseCategory");
  const tstatus = useTranslations("expenseStatus");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { canEdit, org } = useOrganization();
  const input = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [options, setOptions] = useState<ImportOptions>(DEFAULT_OPTIONS);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [done, setDone] = useState<{ imported: number; newSuppliers: number } | null>(null);

  const previewM = useMutation(
    trpc.expenseImport.preview.mutationOptions({
      onSuccess: (p) => {
        setPreview(p);
        setMapping(p.mapping);
        setSelected(new Set(p.rows.filter((r) => r.selected).map((r) => r.line)));
      },
      onError: (e) => toast.error(e.message),
    }),
  );
  const runM = useMutation(
    trpc.expenseImport.run.mutationOptions({
      onSuccess: (r) => {
        setDone({ imported: r.imported, newSuppliers: r.newSuppliers });
        queryClient.invalidateQueries(trpc.expenseImport.pathFilter());
        queryClient.invalidateQueries(trpc.expense.pathFilter());
        queryClient.invalidateQueries(trpc.supplier.pathFilter());
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  const refresh = (next: { mapping?: Mapping | null; options?: ImportOptions; file?: { name: string; text: string } }) => {
    const fl = next.file ?? file;
    if (!fl) return;
    previewM.mutate({
      text: fl.text,
      fileName: fl.name,
      mapping: (next.mapping === undefined ? mapping : next.mapping) ?? undefined,
      options: next.options ?? options,
    });
  };

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    try {
      const fl = { name: picked.name, text: await readText(picked) };
      setFile(fl);
      setDone(null);
      setPreview(null);
      setMapping(null);
      refresh({ file: fl, mapping: null });
    } catch {
      toast.error(t("readError"));
    }
  }

  function downloadTemplate() {
    const csv = [t("tplHeader"), t("tplRow1"), t("tplRow2")].join("\r\n") + "\r\n";
    // A BOM so Excel opens the accents right.
    const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: t("tplFile") });
    a.click();
    URL.revokeObjectURL(url);
  }

  const setField = (field: (typeof IMPORT_FIELDS)[number], value: string) => {
    if (!mapping) return;
    const next = { ...mapping, [field]: value === "" ? null : Number(value) };
    setMapping(next);
    refresh({ mapping: next });
  };
  const setOption = <K extends keyof ImportOptions>(key: K, value: ImportOptions[K]) => {
    const next = { ...options, [key]: value };
    setOptions(next);
    refresh({ options: next });
  };

  const count = selected.size;
  const over = preview?.allowance.expenses != null && count > preview.allowance.expenses;
  const reset = () => {
    setFile(null);
    setPreview(null);
    setMapping(null);
    setDone(null);
  };

  if (org && !canEdit) {
    return (
      <div className="space-y-6">
        <Header />
        <p className="rounded-xl border bg-muted px-4 py-3 text-sm">{t("viewerNote")}</p>
        <ImportHistory canEdit={false} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Header />

      {done ? (
        <section className="flex flex-col items-start gap-3 rounded-xl border bg-card p-5">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <CheckCircle2 className="size-5 text-success" /> {t("done", { count: done.imported })}
          </p>
          {done.newSuppliers > 0 && <p className="text-sm text-muted-foreground">{t("doneSuppliers", { count: done.newSuppliers })}</p>}
          <p className="text-sm text-muted-foreground">{t("doneUndoHint")}</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/expenses" className={buttonVariants()}>
              {t("seeExpenses")}
            </Link>
            <Button variant="outline" onClick={reset}>
              {t("another")}
            </Button>
          </div>
        </section>
      ) : (
        <>
          {/* Step 1 */}
          <section aria-labelledby="step1" className="space-y-3">
            <h2 id="step1" className="text-sm font-semibold">
              {t("step1")}
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <input ref={input} type="file" accept=".csv,.txt,text/csv" className="sr-only" onChange={onFile} tabIndex={-1} />
              <Button onClick={() => input.current?.click()} variant={file ? "outline" : "default"}>
                <FileUp /> {file ? t("otherFile") : t("pick")}
              </Button>
              <Button variant="ghost" onClick={downloadTemplate}>
                <Download /> {t("template")}
              </Button>
            </div>
            {file ? (
              <p className="text-sm text-muted-foreground">
                {preview ? t("fileRows", { name: file.name, count: preview.counts.total }) : previewM.isPending ? t("reading") : file.name}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">{t("fileHint")}</p>
            )}
            {preview && preview.truncated > 0 && <Note>{t("truncated", { count: preview.truncated })}</Note>}
            {preview?.previous && (
              <Note>{t("previous", { date: f.day(preview.previous.createdAt, true), count: preview.previous.importedRows })}</Note>
            )}
          </section>

          {file && !preview && previewM.isPending && <Skeleton className="h-64 w-full rounded-xl" />}

          {preview && mapping && (
            <>
              {/* Step 2 */}
              <section aria-labelledby="step2" className="space-y-4">
                <div>
                  <h2 id="step2" className="text-sm font-semibold">
                    {t("step2")}
                  </h2>
                  <p className="text-xs text-muted-foreground">{t("step2Hint")}</p>
                </div>
                <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                  {IMPORT_FIELDS.map((field) => {
                    const col = mapping[field];
                    const example = col !== null ? preview.sample.find((r) => r[col])?.[col] : null;
                    const required = REQUIRED_FIELDS.includes(field);
                    return (
                      <div key={field} className="min-w-0 space-y-1">
                        <Label htmlFor={`map-${field}`}>
                          {t(`field_${field}`)}
                          {required && <span className="font-normal text-muted-foreground"> · {t("required")}</span>}
                        </Label>
                        <NativeSelect
                          id={`map-${field}`}
                          value={col === null ? "" : String(col)}
                          onChange={(e) => setField(field, e.target.value)}
                          aria-invalid={required && col === null}
                        >
                          <option value="">— {t("notImported")} —</option>
                          {preview.header.map((h, i) => (
                            <option key={i} value={i}>
                              {h || `#${i + 1}`}
                            </option>
                          ))}
                        </NativeSelect>
                        <p className="truncate text-xs text-muted-foreground">{example ? t("example", { value: example }) : " "}</p>
                      </div>
                    );
                  })}
                </div>
                {preview.missing.length > 0 && <p className="text-sm text-danger">{t("missing")}</p>}

                <details className="rounded-xl border bg-card p-4">
                  <summary className="cursor-pointer text-sm font-medium">{t("options")}</summary>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Select label={t("dateOrder")} id="opt-date" value={options.dateOrder} onChange={(v) => setOption("dateOrder", v as ImportOptions["dateOrder"])}>
                      {(["auto", "dmy", "mdy"] as const).map((v) => (
                        <option key={v} value={v}>
                          {t(`date_${v}`)}
                        </option>
                      ))}
                    </Select>
                    <Select label={t("signs")} id="opt-signs" value={options.signs} onChange={(v) => setOption("signs", v as ImportOptions["signs"])}>
                      {(["auto", "abs", "negativeOnly"] as const).map((v) => (
                        <option key={v} value={v}>
                          {t(`signs_${v}`)}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label={t("defaultCurrency")}
                      id="opt-currency"
                      value={options.defaultCurrency}
                      onChange={(v) => setOption("defaultCurrency", v)}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                    <Select
                      label={t("defaultCategory")}
                      id="opt-category"
                      value={options.defaultCategory}
                      onChange={(v) => setOption("defaultCategory", v as ImportOptions["defaultCategory"])}
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {tcat(c)}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label={t("defaultStatus")}
                      id="opt-status"
                      value={options.defaultStatus}
                      onChange={(v) => setOption("defaultStatus", v as ImportOptions["defaultStatus"])}
                    >
                      {EXPENSE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {tstatus(s)}
                        </option>
                      ))}
                    </Select>
                  </div>
                </details>
                {preview.bothSigns && options.signs === "auto" && <Note>{t("bothSignsNote")}</Note>}
              </section>

              {/* Step 3 */}
              {preview.missing.length === 0 && (
                <section aria-labelledby="step3" className="space-y-4">
                  <h2 id="step3" className="text-sm font-semibold">
                    {t("step3")}
                  </h2>
                  <div className={previewM.isPending ? "opacity-60 transition-opacity" : undefined}>
                    <ImportPreview
                      preview={preview}
                      selected={selected}
                      onToggle={(line, on) =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (on) n.add(line);
                          else n.delete(line);
                          return n;
                        })
                      }
                      onToggleAll={(on) => setSelected(on ? new Set(preview.rows.filter((r) => r.canImport).map((r) => r.line)) : new Set())}
                    />
                  </div>
                  <div className="space-y-1 text-sm text-muted-foreground">
                    {preview.newSuppliers > 0 && <p>{t("newSuppliers", { count: preview.newSuppliers })}</p>}
                    {preview.allowance.expenses !== null &&
                      (over ? (
                        <p className="text-danger">{t("overAllowance", { remaining: preview.allowance.expenses })}</p>
                      ) : (
                        <p>{t("allowanceNote", { remaining: preview.allowance.expenses })}</p>
                      ))}
                  </div>
                  <Button
                    size="lg"
                    disabled={count === 0 || over || runM.isPending || previewM.isPending}
                    onClick={() =>
                      file && runM.mutate({ text: file.text, fileName: file.name, mapping, options, lines: [...selected] })
                    }
                  >
                    {runM.isPending ? t("importing") : t("importN", { count })}
                  </Button>
                </section>
              )}
            </>
          )}
        </>
      )}

      <ImportHistory canEdit={canEdit} onUndone={() => !done && refresh({})} />
    </div>
  );
}

function Header() {
  const t = useTranslations("imports");
  return (
    <div>
      <Link href="/expenses" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("back")}
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">{t("title")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">{children}</p>;
}

function Select({
  label,
  id,
  value,
  onChange,
  children,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </NativeSelect>
    </div>
  );
}
