"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useOrganization } from "@/hooks/use-organization";
import { parseAmount } from "@/lib/amount";
import { CONTRACT_BILLINGS, type ContractBilling } from "@/server/contracts/rules";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/server/expenses/rules";
import { useTRPC } from "@/trpc/client";

export interface ContractFormValues {
  title: string;
  supplierName: string | null;
  reference: string | null;
  category: ExpenseCategory;
  departmentId: string | null;
  ownerId: string | null;
  amount: number | null;
  currency: string;
  billing: ContractBilling;
  startDate: string;
  endDate: string | null;
  autoRenew: boolean;
  renewalMonths: number;
  noticeDays: number;
  notes: string | null;
}

export type ContractInitial = Partial<Omit<ContractFormValues, "startDate" | "endDate">> & {
  id?: string;
  startDate?: Date | string;
  endDate?: Date | string | null;
};

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];
const toInput = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

type Errors = Partial<Record<"title" | "amount" | "startDate" | "endDate", string>>;

export function ContractForm({
  initial,
  pending,
  onSubmit,
  onCancel,
}: {
  initial?: ContractInitial;
  pending: boolean;
  onSubmit: (v: ContractFormValues) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("contracts");
  const tcat = useTranslations("expenseCategory");
  const trpc = useTRPC();
  const { members } = useOrganization();
  const suppliers = useQuery(trpc.supplier.options.queryOptions()).data ?? [];
  const departments = useQuery(trpc.department.list.queryOptions()).data ?? [];
  const [autoRenew, setAutoRenew] = useState(initial?.autoRenew ?? false);
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const amount = parseAmount(raw.amount ?? "");
    const next: Errors = {};
    if (!raw.title?.trim()) next.title = t("needTitle");
    if (amount !== null && (Number.isNaN(amount) || amount <= 0)) next.amount = t("badAmount");
    if (!raw.startDate) next.startDate = t("needStart");
    if (raw.endDate && raw.startDate && raw.endDate < raw.startDate) next.endDate = t("endBeforeStart");
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
      title: raw.title.trim(),
      supplierName: raw.supplierName?.trim() || null,
      reference: raw.reference?.trim() || null,
      category: raw.category as ExpenseCategory,
      departmentId: raw.departmentId || null,
      ownerId: raw.ownerId || null,
      amount,
      currency: raw.currency,
      billing: raw.billing as ContractBilling,
      startDate: raw.startDate,
      endDate: raw.endDate || null,
      autoRenew,
      renewalMonths: autoRenew ? Math.max(1, Number(raw.renewalMonths) || 12) : (initial?.renewalMonths ?? 12),
      noticeDays: autoRenew ? Math.max(0, Number(raw.noticeDays) || 0) : 0,
      notes: raw.notes?.trim() || null,
    });
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`c-${k}-error`} className="text-xs text-danger">
        {errors[k]}
      </p>
    ) : null;
  const opt = <span className="font-normal text-muted-foreground"> · {t("optional")}</span>;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="c-title">{t("fTitle")}</Label>
        <Input
          id="c-title"
          name="title"
          defaultValue={initial?.title ?? ""}
          placeholder={t("fTitlePh")}
          maxLength={150}
          autoFocus
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? "c-title-error" : undefined}
        />
        {err("title")}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="c-supplier">
            {t("fSupplier")}
            {opt}
          </Label>
          <Input id="c-supplier" name="supplierName" list="c-suppliers" autoComplete="off" defaultValue={initial?.supplierName ?? ""} maxLength={120} />
          <datalist id="c-suppliers">
            {suppliers.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-reference">
            {t("fReference")}
            {opt}
          </Label>
          <Input id="c-reference" name="reference" defaultValue={initial?.reference ?? ""} maxLength={80} />
        </div>
      </div>

      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="c-amount">
            {t("fAmount")}
            {opt}
          </Label>
          <Input
            id="c-amount"
            name="amount"
            inputMode="decimal"
            className="num"
            defaultValue={initial?.amount != null ? String(initial.amount) : ""}
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? "c-amount-error" : undefined}
          />
          {err("amount")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-currency">{t("fCurrency")}</Label>
          <NativeSelect id="c-currency" name="currency" defaultValue={initial?.currency ?? "EUR"}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="c-billing">{t("fBilling")}</Label>
          <NativeSelect id="c-billing" name="billing" defaultValue={initial?.billing ?? "MONTHLY"}>
            {CONTRACT_BILLINGS.map((b) => (
              <option key={b} value={b}>
                {t(`billing_${b}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-category">{t("fCategory")}</Label>
          <NativeSelect id="c-category" name="category" defaultValue={initial?.category ?? "SERVICES"}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tcat(c)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="c-start">{t("fStart")}</Label>
          <Input
            id="c-start"
            name="startDate"
            type="date"
            defaultValue={toInput(initial?.startDate) || new Date().toISOString().slice(0, 10)}
            aria-invalid={!!errors.startDate}
            aria-describedby={errors.startDate ? "c-startDate-error" : undefined}
          />
          {err("startDate")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-end">
            {t("fEnd")}
            {opt}
          </Label>
          <Input
            id="c-end"
            name="endDate"
            type="date"
            defaultValue={toInput(initial?.endDate)}
            aria-invalid={!!errors.endDate}
            aria-describedby={errors.endDate ? "c-endDate-error" : "c-end-hint"}
          />
          {errors.endDate ? err("endDate") : <p id="c-end-hint" className="text-xs text-muted-foreground">{t("fEndHint")}</p>}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={autoRenew}
          onChange={(e) => setAutoRenew(e.target.checked)}
          className="size-4 rounded border-input accent-primary"
        />
        {t("fAutoRenew")}
      </label>
      {autoRenew && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="c-renewal">{t("fRenewalMonths")}</Label>
            <Input id="c-renewal" name="renewalMonths" type="number" min={1} max={120} className="num" defaultValue={initial?.renewalMonths ?? 12} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-notice">{t("fNoticeDays")}</Label>
            <Input
              id="c-notice"
              name="noticeDays"
              type="number"
              min={0}
              max={730}
              className="num"
              defaultValue={initial?.noticeDays ?? 90}
              aria-describedby="c-notice-hint"
            />
          </div>
          <p id="c-notice-hint" className="text-xs text-muted-foreground sm:col-span-2">
            {t("fNoticeHint")}
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="c-owner">
            {t("fOwner")}
            {opt}
          </Label>
          <NativeSelect id="c-owner" name="ownerId" defaultValue={initial?.ownerId ?? ""}>
            <option value="">{t("fNone")}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name ?? m.email}
              </option>
            ))}
          </NativeSelect>
        </div>
        {departments.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="c-department">
              {t("fDepartment")}
              {opt}
            </Label>
            <NativeSelect id="c-department" name="departmentId" defaultValue={initial?.departmentId ?? ""}>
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
        <Label htmlFor="c-notes">
          {t("fNotes")}
          {opt}
        </Label>
        <Textarea id="c-notes" name="notes" defaultValue={initial?.notes ?? ""} maxLength={2000} rows={3} />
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
