"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { formatVat, normalizeVat } from "@/lib/vat";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/server/expenses/rules";

export const COUNTRIES = ["IT", "SM", "CH", "FR", "DE", "ES", "AT", "NL", "BE", "IE", "GB", "US"] as const;

export interface SupplierFormValues {
  name: string;
  legalName: string | null;
  vatNumber: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  country: string | null;
  defaultCategory: ExpenseCategory | null;
  notes: string | null;
}

export type SupplierInitial = Partial<SupplierFormValues> & { id?: string };

type Errors = Partial<Record<"name" | "vatNumber" | "email", string>>;

interface Props {
  initial?: SupplierInitial;
  pending: boolean;
  onSubmit: (values: SupplierFormValues) => void;
  onCancel: () => void;
}

export function SupplierForm({ initial, pending, onSubmit, onCancel }: Props) {
  const t = useTranslations("suppliers");
  const tcat = useTranslations("expenseCategory");
  const tcountry = useTranslations("countries");
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const next: Errors = {};
    const text = (k: string) => raw[k]?.trim() || null;
    if (!raw.name?.trim()) next.name = t("needName");
    const country = raw.country || null;
    const vat = text("vatNumber");
    if (vat) {
      // Same check as the server, so a typo shows before saving.
      const r = normalizeVat(vat, country ?? "IT");
      if (!r.ok) next.vatNumber = r.reason === "checksum" ? t("vatChecksum") : t("vatFormat");
    }
    const email = text("email");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = t("badEmail");
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
      name: raw.name.trim(),
      legalName: text("legalName"),
      vatNumber: vat,
      email,
      phone: text("phone"),
      website: text("website"),
      address: text("address"),
      country,
      defaultCategory: (raw.defaultCategory || null) as ExpenseCategory | null,
      notes: text("notes"),
    });
  }

  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`s-${k}-error`} className="text-xs text-danger">
        {errors[k]}
      </p>
    ) : null;
  const opt = <span className="font-normal text-muted-foreground"> · {t("optional")}</span>;
  const field = (k: keyof SupplierFormValues, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`s-${k}`}>
        {label}
        {opt}
      </Label>
      <Input id={`s-${k}`} name={k} defaultValue={(initial?.[k] as string | null) ?? ""} {...props} />
    </div>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="s-name">{t("fName")}</Label>
        <Input
          id="s-name"
          name="name"
          defaultValue={initial?.name ?? ""}
          placeholder={t("fNamePh")}
          maxLength={120}
          autoFocus
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "s-name-error" : undefined}
        />
        {err("name")}
      </div>
      {field("legalName", t("fLegalName"), { maxLength: 160 })}

      <div className="grid grid-cols-[1fr_8.5rem] gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="s-vatNumber">
            {t("fVat")}
            {opt}
          </Label>
          <Input
            id="s-vatNumber"
            name="vatNumber"
            className="num"
            defaultValue={initial?.vatNumber ? formatVat(initial.vatNumber) : ""}
            maxLength={40}
            aria-invalid={!!errors.vatNumber}
            aria-describedby={errors.vatNumber ? "s-vatNumber-error" : "s-vat-hint"}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-country">{t("fCountry")}</Label>
          <NativeSelect id="s-country" name="country" defaultValue={initial?.country ?? "IT"}>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {tcountry(c)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {errors.vatNumber ? (
        err("vatNumber")
      ) : (
        <p id="s-vat-hint" className="-mt-2 text-xs text-muted-foreground">
          {t("fVatHint")}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="s-email">
            {t("fEmail")}
            {opt}
          </Label>
          <Input
            id="s-email"
            name="email"
            type="email"
            defaultValue={initial?.email ?? ""}
            maxLength={160}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "s-email-error" : undefined}
          />
          {err("email")}
        </div>
        {field("phone", t("fPhone"), { type: "tel", maxLength: 40 })}
      </div>
      {field("website", t("fWebsite"), { maxLength: 200, placeholder: "https://" })}
      {field("address", t("fAddress"), { maxLength: 300 })}

      <div className="space-y-1.5">
        <Label htmlFor="s-defaultCategory">
          {t("fDefaultCategory")}
          {opt}
        </Label>
        <NativeSelect id="s-defaultCategory" name="defaultCategory" defaultValue={initial?.defaultCategory ?? ""}>
          <option value="">{t("fNone")}</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {tcat(c)}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">{t("fDefaultCategoryHint")}</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="s-notes">
          {t("fNotes")}
          {opt}
        </Label>
        <Textarea id="s-notes" name="notes" defaultValue={initial?.notes ?? ""} maxLength={2000} rows={3} />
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
