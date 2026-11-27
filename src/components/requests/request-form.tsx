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
import { REQUEST_CADENCES, type RequestCadence } from "@/server/requests/rules";
import { useTRPC } from "@/trpc/client";

/** Exactly what request.create takes (the date as YYYY-MM-DD). */
export interface RequestFormValues {
  title: string;
  vendor: string | null;
  reason: string | null;
  amount: number;
  currency: string;
  cadence: RequestCadence;
  neededBy: string | null;
  departmentId: string | null;
}

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];
type Errors = Partial<Record<"title" | "amount", string>>;

export function RequestForm({ pending, onSubmit, onCancel }: { pending: boolean; onSubmit: (values: RequestFormValues) => void; onCancel: () => void }) {
  const trpc = useTRPC();
  const t = useTranslations("requests");
  const departments = useQuery(trpc.department.list.queryOptions()).data ?? [];
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const amount = parseAmount(raw.amount ?? "");
    const next: Errors = {};
    if (!raw.title?.trim()) next.title = t("needTitle");
    if (amount === null || Number.isNaN(amount) || amount <= 0) next.amount = t("needAmount");
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
      title: raw.title.trim(),
      vendor: raw.vendor?.trim() || null,
      reason: raw.reason?.trim() || null,
      amount: Math.round(amount! * 100) / 100,
      currency: raw.currency,
      cadence: raw.cadence as RequestCadence,
      neededBy: raw.neededBy || null,
      departmentId: raw.departmentId || null,
    });
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`request-${k}-error`} className="text-xs text-danger" role="alert">
        {errors[k]}
      </p>
    ) : null;
  const opt = <span className="font-normal text-muted-foreground"> · {t("optional")}</span>;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="request-title">{t("fTitle")}</Label>
        <Input
          id="request-title"
          name="title"
          placeholder={t("fTitlePh")}
          maxLength={120}
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? "request-title-error" : undefined}
          autoFocus
        />
        {err("title")}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_6rem_10rem]">
        <div className="space-y-1.5">
          <Label htmlFor="request-amount">{t("fAmount")}</Label>
          <Input
            id="request-amount"
            name="amount"
            inputMode="decimal"
            placeholder="0,00"
            className="num"
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? "request-amount-error" : undefined}
          />
          {err("amount")}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="request-currency">{t("fCurrency")}</Label>
          <NativeSelect id="request-currency" name="currency" defaultValue="EUR">
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="request-cadence">{t("fCadence")}</Label>
          <NativeSelect id="request-cadence" name="cadence" defaultValue="MONTHLY">
            {REQUEST_CADENCES.map((c) => (
              <option key={c} value={c}>
                {t(`cadence_${c}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="request-vendor">
            {t("fVendor")}
            {opt}
          </Label>
          <Input id="request-vendor" name="vendor" maxLength={120} placeholder={t("fVendorPh")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="request-needed">
            {t("fNeededBy")}
            {opt}
          </Label>
          <Input id="request-needed" name="neededBy" type="date" />
        </div>
      </div>

      {departments.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="request-department">
            {t("fDepartment")}
            {opt}
          </Label>
          <NativeSelect id="request-department" name="departmentId" defaultValue="">
            <option value="">{t("fDepartmentNone")}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="request-reason">
          {t("fReason")}
          {opt}
        </Label>
        <Textarea id="request-reason" name="reason" maxLength={1000} rows={3} placeholder={t("fReasonPh")} />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t("sending") : t("send")}
        </Button>
      </div>
    </form>
  );
}
