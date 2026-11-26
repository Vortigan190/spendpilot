"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { parseAmount } from "@/lib/amount";
import { BUDGET_PERIODS, BUDGET_SCOPES, type BudgetPeriod, type BudgetScope } from "@/server/budgets/rules";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/server/expenses/rules";
import { useTRPC } from "@/trpc/client";

export interface BudgetFormValues {
  name: string;
  scope: BudgetScope;
  category: ExpenseCategory | null;
  departmentId: string | null;
  period: BudgetPeriod;
  amount: number;
  currency: string;
  warnAt: number;
  notes: string | null;
}

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];

type Errors = Partial<Record<"name" | "amount" | "departmentId", string>>;

interface Props {
  initial?: Partial<BudgetFormValues>;
  pending: boolean;
  onSubmit: (values: BudgetFormValues) => void;
  onCancel: () => void;
}

export function BudgetForm({ initial, pending, onSubmit, onCancel }: Props) {
  const t = useTranslations("budgets");
  const tcat = useTranslations("expenseCategory");
  const trpc = useTRPC();
  const departments = useQuery(trpc.department.list.queryOptions()).data ?? [];
  const [scope, setScope] = useState<BudgetScope>(initial?.scope ?? "ALL");
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const amount = parseAmount(raw.amount ?? "") ?? NaN;
    const next: Errors = {};
    if (!raw.name?.trim()) next.name = t("needName");
    if (!Number.isFinite(amount) || amount <= 0) next.amount = t("needAmount");
    if (scope === "DEPARTMENT" && !raw.departmentId) next.departmentId = t("needDepartment");
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
      name: raw.name.trim(),
      scope,
      category: scope === "CATEGORY" ? (raw.category as ExpenseCategory) : null,
      departmentId: scope === "DEPARTMENT" ? raw.departmentId : null,
      period: raw.period as BudgetPeriod,
      amount,
      currency: raw.currency,
      warnAt: Number(raw.warnAt),
      notes: raw.notes?.trim() || null,
    });
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`b-${k}-error`} className="text-xs text-danger">
        {errors[k]}
      </p>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="b-name">{t("fName")}</Label>
        <Input
          id="b-name"
          name="name"
          defaultValue={initial?.name ?? ""}
          placeholder={t("fNamePh")}
          maxLength={80}
          autoFocus
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "b-name-error" : undefined}
        />
        {err("name")}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="b-scope">{t("fScope")}</Label>
        <NativeSelect id="b-scope" name="scope" value={scope} onChange={(e) => setScope(e.target.value as BudgetScope)}>
          {BUDGET_SCOPES.map((s) => (
            <option key={s} value={s}>
              {t(`scope${s}`)}
            </option>
          ))}
        </NativeSelect>
        {(scope === "ALL" || scope === "SUBSCRIPTIONS") && <p className="text-xs text-muted-foreground">{t("subsNote")}</p>}
      </div>

      {scope === "CATEGORY" && (
        <div className="space-y-1.5">
          <Label htmlFor="b-category">{t("fCategory")}</Label>
          <NativeSelect id="b-category" name="category" defaultValue={initial?.category ?? "MARKETING"}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tcat(c)}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}

      {scope === "DEPARTMENT" &&
        (departments.length ? (
          <div className="space-y-1.5">
            <Label htmlFor="b-departmentId">{t("fDepartment")}</Label>
            <NativeSelect
              id="b-departmentId"
              name="departmentId"
              defaultValue={initial?.departmentId ?? departments[0]?.id}
              aria-invalid={!!errors.departmentId}
              aria-describedby={errors.departmentId ? "b-departmentId-error" : undefined}
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </NativeSelect>
            {err("departmentId")}
          </div>
        ) : (
          <p className="rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
            <Link href="/settings/departments" className="underline-offset-4 hover:underline">
              {t("noDepartments")}
            </Link>
          </p>
        ))}

      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="b-amount">{t("fAmount")}</Label>
          <Input
            id="b-amount"
            name="amount"
            inputMode="decimal"
            className="num"
            defaultValue={initial?.amount ? String(initial.amount) : ""}
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? "b-amount-error" : undefined}
          />
          {err("amount")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="b-currency">{t("fCurrency")}</Label>
          <NativeSelect id="b-currency" name="currency" defaultValue={initial?.currency ?? "EUR"}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="b-period">{t("fPeriod")}</Label>
          <NativeSelect id="b-period" name="period" defaultValue={initial?.period ?? "MONTHLY"}>
            {BUDGET_PERIODS.map((p) => (
              <option key={p} value={p}>
                {t(`period${p}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="b-warnAt">{t("fWarnAt")}</Label>
          <NativeSelect id="b-warnAt" name="warnAt" defaultValue={String(initial?.warnAt ?? 80)} aria-describedby="b-warn-hint">
            {[50, 60, 70, 75, 80, 85, 90, 95, 100].map((p) => (
              <option key={p} value={p}>
                {p}%
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <p id="b-warn-hint" className="-mt-2 text-xs text-muted-foreground">
        {t("fWarnAtHint")}
      </p>

      <div className="space-y-1.5">
        <Label htmlFor="b-notes">
          {t("fNotes")}
          <span className="font-normal text-muted-foreground"> · {t("optional")}</span>
        </Label>
        <Textarea id="b-notes" name="notes" defaultValue={initial?.notes ?? ""} maxLength={1000} rows={2} />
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
