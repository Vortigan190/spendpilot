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
import {
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  EXPENSE_TYPES,
  PAYMENT_METHODS,
  type ExpenseCategory,
  type ExpenseStatus,
  type ExpenseType,
  type PaymentMethod,
} from "@/server/expenses/rules";
import { findByName } from "@/server/suppliers/rules";
import type { ExpenseDTO } from "@/server/trpc/routers/expense";
import { useTRPC } from "@/trpc/client";

/** Exactly what expense.create / expense.update take (dates as YYYY-MM-DD). */
export interface ExpenseFormValues {
  description: string;
  supplierName: string | null;
  departmentId: string | null;
  projectId: string | null;
  category: ExpenseCategory;
  type: ExpenseType;
  amount: number;
  vatAmount: number | null;
  currency: string;
  expenseDate: string;
  dueDate: string | null;
  paidAt: string | null;
  status: ExpenseStatus;
  paymentMethod: PaymentMethod | null;
  invoiceNumber: string | null;
  employeeName: string | null;
  notes: string | null;
  supplierVatNumber?: string | null;
}

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];
const toInput = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const today = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

type Errors = Partial<Record<"description" | "amount" | "vatAmount" | "expenseDate", string>>;

/** Values to start a new expense from (a read e-invoice); the person checks them and saves. */
export type ExpensePrefill = Partial<
  Pick<
    ExpenseDTO,
    "description" | "supplierName" | "category" | "type" | "amount" | "vatAmount" | "currency" | "expenseDate" | "dueDate" | "paidAt" | "status" | "paymentMethod" | "invoiceNumber" | "notes"
  >
> & { supplierVatNumber?: string | null };

interface Props {
  initial?: ExpenseDTO;
  prefill?: ExpensePrefill;
  /** Admins get a link to set departments up. */
  canManageDepartments?: boolean;
  pending: boolean;
  onSubmit: (values: ExpenseFormValues) => void;
  onCancel: () => void;
}

export function ExpenseForm({ initial, prefill, canManageDepartments, pending, onSubmit, onCancel }: Props) {
  // Editing shows the expense; a new one may start from read values.
  const seed: (ExpensePrefill & Partial<Pick<ExpenseDTO, "departmentId" | "projectId" | "projectName" | "employeeName">>) | undefined = initial ?? prefill;
  const trpc = useTRPC();
  const suppliers = useQuery(trpc.supplier.options.queryOptions()).data ?? [];
  const departments = useQuery(trpc.department.list.queryOptions()).data ?? [];
  // Open projects, plus the one this expense already has even if it was closed since.
  const projects = (useQuery(trpc.project.list.queryOptions()).data ?? []).filter((p) => !p.closedAt || p.id === initial?.projectId);
  const t = useTranslations("expenses");
  const tcat = useTranslations("expenseCategory");
  const ttype = useTranslations("expenseType");
  const tstatus = useTranslations("expenseStatus");
  const tmethod = useTranslations("paymentMethod");
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<ExpenseStatus>(seed?.status ?? "PAID");
  const [type, setType] = useState<ExpenseType>(seed?.type ?? "ONE_TIME");
  const [category, setCategory] = useState<ExpenseCategory>(seed?.category ?? "OTHER");
  // A known supplier's usual category fills in, until the category is picked by hand.
  const [categoryTouched, setCategoryTouched] = useState(!!initial);

  function onSupplier(typed: string) {
    if (categoryTouched) return;
    const known = findByName(suppliers, typed);
    if (known?.defaultCategory) setCategory(known.defaultCategory);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const amount = parseAmount(raw.amount ?? "");
    const vat = parseAmount(raw.vatAmount ?? "");
    const next: Errors = {};
    if (!raw.description?.trim()) next.description = t("needDescription");
    if (amount === null || Number.isNaN(amount) || amount <= 0) next.amount = t("needAmount");
    if (vat !== null && (Number.isNaN(vat) || vat < 0 || (amount !== null && vat > amount))) next.vatAmount = t("vatTooHigh");
    if (!raw.expenseDate) next.expenseDate = t("needDate");
    setErrors(next);
    if (Object.keys(next).length) return;

    onSubmit({
      description: raw.description.trim(),
      supplierName: raw.supplierName?.trim() || null,
      departmentId: raw.departmentId || null,
      projectId: raw.projectId || null,
      category,
      type,
      amount: amount!,
      vatAmount: vat,
      currency: raw.currency,
      expenseDate: raw.expenseDate,
      dueDate: raw.dueDate || null,
      paidAt: status === "PAID" ? raw.paidAt || null : null,
      status,
      paymentMethod: (raw.paymentMethod || null) as PaymentMethod | null,
      invoiceNumber: raw.invoiceNumber?.trim() || null,
      employeeName: type === "REIMBURSEMENT" ? raw.employeeName?.trim() || null : null,
      notes: raw.notes?.trim() || null,
      // The e-invoice's VAT number belongs to the supplier it named: dropped if the name was changed.
      supplierVatNumber:
        prefill?.supplierVatNumber && (raw.supplierName?.trim() || null) === (prefill.supplierName ?? null) ? prefill.supplierVatNumber : null,
    });
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`${k}-error`} className="text-xs text-danger">
        {errors[k]}
      </p>
    ) : null;
  const opt = <span className="font-normal text-muted-foreground"> · {t("optional")}</span>;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="description">{t("fDescription")}</Label>
        <Input
          id="description"
          name="description"
          defaultValue={seed?.description}
          placeholder={t("fDescriptionPh")}
          maxLength={200}
          aria-invalid={!!errors.description}
          aria-describedby={errors.description ? "description-error" : undefined}
          autoFocus
        />
        {err("description")}
      </div>

      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amount">{t("fAmount")}</Label>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            className="num"
            defaultValue={seed?.amount != null ? String(seed.amount) : ""}
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? "amount-error" : undefined}
          />
          {err("amount")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="currency">{t("fCurrency")}</Label>
          <NativeSelect id="currency" name="currency" defaultValue={seed?.currency ?? "EUR"}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="vatAmount">
            {t("fVat")}
            {opt}
          </Label>
          <Input
            id="vatAmount"
            name="vatAmount"
            inputMode="decimal"
            className="num"
            defaultValue={seed?.vatAmount != null ? String(seed.vatAmount) : ""}
            aria-invalid={!!errors.vatAmount}
            aria-describedby={errors.vatAmount ? "vatAmount-error" : undefined}
          />
          {err("vatAmount")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="supplierName">
            {t("fSupplier")}
            {opt}
          </Label>
          <Input
            id="supplierName"
            name="supplierName"
            list="supplier-options"
            autoComplete="off"
            defaultValue={seed?.supplierName ?? ""}
            maxLength={120}
            onChange={(e) => onSupplier(e.target.value)}
            aria-describedby="supplier-hint"
          />
          <datalist id="supplier-options">
            {suppliers.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          <p id="supplier-hint" className="text-xs text-muted-foreground">
            {t("fSupplierHint")}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="category">{t("fCategory")}</Label>
          <NativeSelect
            id="category"
            name="category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as ExpenseCategory);
              setCategoryTouched(true);
            }}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {tcat(c)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="type">{t("fType")}</Label>
          <NativeSelect id="type" name="type" value={type} onChange={(e) => setType(e.target.value as ExpenseType)}>
            {EXPENSE_TYPES.map((c) => (
              <option key={c} value={c}>
                {ttype(c)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      {departments.length > 0 ? (
        <div className="space-y-1.5">
          <Label htmlFor="departmentId">
            {t("fDepartment")}
            {opt}
          </Label>
          <NativeSelect id="departmentId" name="departmentId" defaultValue={seed?.departmentId ?? ""}>
            <option value="">{t("fNone")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        canManageDepartments && (
          <p className="text-xs text-muted-foreground">
            <Link href="/settings/departments" className="underline-offset-4 hover:text-foreground hover:underline">
              {t("manageDepartments")}
            </Link>
          </p>
        )
      )}

      {projects.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="projectId">
            {t("fProject")}
            {opt}
          </Label>
          <NativeSelect id="projectId" name="projectId" defaultValue={seed?.projectId ?? ""}>
            <option value="">{t("fNone")}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.client ? `${p.name} · ${p.client}` : p.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}

      {type === "REIMBURSEMENT" && (
        <div className="space-y-1.5">
          <Label htmlFor="employeeName">{t("fEmployee")}</Label>
          <Input id="employeeName" name="employeeName" defaultValue={seed?.employeeName ?? ""} maxLength={120} />
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="expenseDate">{t("fDate")}</Label>
          <Input
            id="expenseDate"
            name="expenseDate"
            type="date"
            defaultValue={seed?.expenseDate ? toInput(seed.expenseDate) : today()}
            aria-invalid={!!errors.expenseDate}
            aria-describedby={errors.expenseDate ? "expenseDate-error" : undefined}
          />
          {err("expenseDate")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="status">{t("fStatus")}</Label>
          <NativeSelect id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value as ExpenseStatus)}>
            {EXPENSE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {tstatus(s)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {status === "PAID" ? (
          <div className="space-y-1.5">
            <Label htmlFor="paidAt">
              {t("fPaidAt")}
              {opt}
            </Label>
            <Input id="paidAt" name="paidAt" type="date" defaultValue={toInput(seed?.paidAt)} />
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="dueDate">
              {t("fDue")}
              {opt}
            </Label>
            <Input id="dueDate" name="dueDate" type="date" defaultValue={toInput(seed?.dueDate)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="paymentMethod">
            {t("fMethod")}
            {opt}
          </Label>
          <NativeSelect id="paymentMethod" name="paymentMethod" defaultValue={seed?.paymentMethod ?? ""}>
            <option value="">{t("fNone")}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {tmethod(m)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {/* A paid expense keeps its due date when edited. */}
      {status === "PAID" && <input type="hidden" name="dueDate" value={toInput(seed?.dueDate)} />}

      <div className="space-y-1.5">
        <Label htmlFor="invoiceNumber">
          {t("fInvoice")}
          {opt}
        </Label>
        <Input id="invoiceNumber" name="invoiceNumber" defaultValue={seed?.invoiceNumber ?? ""} maxLength={60} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes">
          {t("fNotes")}
          {opt}
        </Label>
        <Textarea id="notes" name="notes" defaultValue={seed?.notes ?? ""} maxLength={2000} rows={3} />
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
