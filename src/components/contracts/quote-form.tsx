"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { parseAmount } from "@/lib/amount";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/server/expenses/rules";
import { useTRPC } from "@/trpc/client";

export interface QuoteFormValues {
  title: string;
  request: string | null;
  supplierName: string | null;
  departmentId: string | null;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  quoteDate: string;
  validUntil: string | null;
  notes: string | null;
}

export type QuoteInitial = Partial<Omit<QuoteFormValues, "quoteDate" | "validUntil">> & {
  id?: string;
  quoteDate?: Date | string;
  validUntil?: Date | string | null;
};

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];
const toInput = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

type Errors = Partial<Record<"title" | "amount" | "quoteDate", string>>;

export function QuoteForm({
  initial,
  requests,
  pending,
  onSubmit,
  onCancel,
}: {
  initial?: QuoteInitial;
  /** Request names already in use, offered as suggestions. */
  requests: string[];
  pending: boolean;
  onSubmit: (v: QuoteFormValues) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("quotes");
  const tcat = useTranslations("expenseCategory");
  const trpc = useTRPC();
  const suppliers = useQuery(trpc.supplier.options.queryOptions()).data ?? [];
  const departments = useQuery(trpc.department.list.queryOptions()).data ?? [];
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const amount = parseAmount(raw.amount ?? "");
    const next: Errors = {};
    if (!raw.title?.trim()) next.title = t("needTitle");
    if (amount === null || Number.isNaN(amount) || amount <= 0) next.amount = t("needAmount");
    if (!raw.quoteDate) next.quoteDate = t("needDate");
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
      title: raw.title.trim(),
      request: raw.request?.trim() || null,
      supplierName: raw.supplierName?.trim() || null,
      departmentId: raw.departmentId || null,
      category: raw.category as ExpenseCategory,
      amount: amount!,
      currency: raw.currency,
      quoteDate: raw.quoteDate,
      validUntil: raw.validUntil || null,
      notes: raw.notes?.trim() || null,
    });
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`q-${k}-error`} className="text-xs text-danger">
        {errors[k]}
      </p>
    ) : null;
  const opt = <span className="font-normal text-muted-foreground"> · {t("optional")}</span>;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="q-title">{t("fTitle")}</Label>
        <Input
          id="q-title"
          name="title"
          defaultValue={initial?.title ?? ""}
          placeholder={t("fTitlePh")}
          maxLength={150}
          autoFocus
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? "q-title-error" : undefined}
        />
        {err("title")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="q-request">
          {t("fRequest")}
          {opt}
        </Label>
        <Input
          id="q-request"
          name="request"
          list="q-requests"
          autoComplete="off"
          defaultValue={initial?.request ?? ""}
          placeholder={t("fRequestPh")}
          maxLength={100}
          aria-describedby="q-request-hint"
        />
        <datalist id="q-requests">
          {requests.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <p id="q-request-hint" className="text-xs text-muted-foreground">
          {t("fRequestHint")}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="q-supplier">
          {t("fSupplier")}
          {opt}
        </Label>
        <Input id="q-supplier" name="supplierName" list="q-suppliers" autoComplete="off" defaultValue={initial?.supplierName ?? ""} maxLength={120} />
        <datalist id="q-suppliers">
          {suppliers.map((s) => (
            <option key={s.id} value={s.name} />
          ))}
        </datalist>
      </div>

      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="q-amount">{t("fAmount")}</Label>
          <Input
            id="q-amount"
            name="amount"
            inputMode="decimal"
            className="num"
            defaultValue={initial?.amount ? String(initial.amount) : ""}
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? "q-amount-error" : undefined}
          />
          {err("amount")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="q-currency">{t("fCurrency")}</Label>
          <NativeSelect id="q-currency" name="currency" defaultValue={initial?.currency ?? "EUR"}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="q-date">{t("fDate")}</Label>
          <Input
            id="q-date"
            name="quoteDate"
            type="date"
            defaultValue={toInput(initial?.quoteDate) || new Date().toISOString().slice(0, 10)}
            aria-invalid={!!errors.quoteDate}
            aria-describedby={errors.quoteDate ? "q-quoteDate-error" : undefined}
          />
          {err("quoteDate")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="q-valid">
            {t("fValidUntil")}
            {opt}
          </Label>
          <Input id="q-valid" name="validUntil" type="date" defaultValue={toInput(initial?.validUntil)} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="q-category">{t("fCategory")}</Label>
          <NativeSelect id="q-category" name="category" defaultValue={initial?.category ?? "OTHER"}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tcat(c)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {departments.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="q-department">
              {t("fDepartment")}
              {opt}
            </Label>
            <NativeSelect id="q-department" name="departmentId" defaultValue={initial?.departmentId ?? ""}>
              <option value="">{t("fNone")}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="q-notes">
          {t("fNotes")}
          {opt}
        </Label>
        <Textarea id="q-notes" name="notes" defaultValue={initial?.notes ?? ""} maxLength={2000} rows={3} />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}
