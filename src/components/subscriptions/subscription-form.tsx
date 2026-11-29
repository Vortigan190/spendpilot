"use client";

import { useState } from "react";
import { CANCEL_METHODS } from "@/types";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useOrganization } from "@/hooks/use-organization";
import { subscriptionInput, type SubscriptionInput } from "@/lib/validators";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES, type SubscriptionDTO } from "@/types";

const toDateInput = (d: Date | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

type Errors = Partial<Record<keyof SubscriptionInput, string>>;

/** Values to start a new subscription from (an approved purchase request, say). */
export interface SubscriptionPrefill {
  name?: string;
  amount?: number;
  currency?: string;
  billingCycle?: "MONTHLY" | "ANNUAL";
}

interface Props {
  initial?: SubscriptionDTO;
  /** Only for a new subscription: `initial` wins when both are given. */
  prefill?: SubscriptionPrefill;
  submitLabel: string;
  pending: boolean;
  onSubmit: (data: ReturnType<typeof subscriptionInput.parse>) => void;
  onCancel?: () => void;
}

export function SubscriptionForm({ initial, prefill, submitLabel, pending, onSubmit, onCancel }: Props) {
  const t = useTranslations("form");
  const ts = useTranslations("status");
  const tcy = useTranslations("cycle");
  const tc = useTranslations("common");
  const { categories, members, canEdit, can } = useOrganization();
  const ownership = can("teamOwnership");
  const [errors, setErrors] = useState<Errors>({});

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const parsed = subscriptionInput.safeParse({
      ...raw,
      nextRenewalDate: raw.nextRenewalDate || null,
      lastPaymentDate: raw.lastPaymentDate || null,
      categoryId: raw.categoryId || null,
      cancelMethod: raw.cancelMethod || null,
      ownerId: raw.ownerId || null,
      seats: raw.seats === "" ? null : raw.seats,
      seatsUsed: raw.seatsUsed === "" ? null : raw.seatsUsed,
      tags: raw.tags ? raw.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SubscriptionInput;
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    onSubmit(parsed.data);
  }

  const field = (name: keyof SubscriptionInput, label: string, input: React.ReactNode, hint?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      {input}
      {errors[name] ? (
        <p className="text-xs text-destructive" role="alert">
          {errors[name]}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-8">
      <fieldset disabled={!canEdit || pending} className="space-y-8">
        <section className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-sm font-semibold sm:col-span-2">{t("serviceSection")}</h2>
          {field("name", t("name"), <Input id="name" name="name" defaultValue={initial?.name ?? prefill?.name} placeholder={t("namePlaceholder")} required aria-invalid={!!errors.name} />, t("nameHint"))}
          {field("website", t("website"), <Input id="website" name="website" type="url" defaultValue={initial?.website ?? ""} placeholder="https://" aria-invalid={!!errors.website} />)}
          {field(
            "categoryId",
            t("category"),
            <NativeSelect id="categoryId" name="categoryId" defaultValue={initial?.categoryId ?? ""}>
              <option value="">{t("categoryAuto")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </NativeSelect>,
          )}
          {field(
            "status",
            t("status"),
            <NativeSelect id="status" name="status" defaultValue={initial?.status ?? "ACTIVE"}>
              {SUBSCRIPTION_STATUSES.map((s) => (
                <option key={s} value={s}>{ts(s)}</option>
              ))}
            </NativeSelect>,
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <h2 className="text-sm font-semibold sm:col-span-3">{t("costSection")}</h2>
          {field("amount", t("amount"), <Input id="amount" name="amount" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={initial?.amount ?? prefill?.amount ?? ""} className="num" required aria-invalid={!!errors.amount} />)}
          {field("currency", t("currency"), <Input id="currency" name="currency" defaultValue={initial?.currency ?? prefill?.currency ?? "EUR"} maxLength={3} className="num uppercase" aria-invalid={!!errors.currency} />)}
          {field(
            "billingCycle",
            t("billingCycle"),
            <NativeSelect id="billingCycle" name="billingCycle" defaultValue={initial?.billingCycle ?? prefill?.billingCycle ?? "MONTHLY"}>
              {BILLING_CYCLES.map((c) => (
                <option key={c} value={c}>{tcy(c)}</option>
              ))}
            </NativeSelect>,
          )}
          {field("nextRenewalDate", t("nextRenewal"), <Input id="nextRenewalDate" name="nextRenewalDate" type="date" defaultValue={toDateInput(initial?.nextRenewalDate)} />)}
          {field("lastPaymentDate", t("lastPayment"), <Input id="lastPaymentDate" name="lastPaymentDate" type="date" defaultValue={toDateInput(initial?.lastPaymentDate)} />)}
          <div className="grid grid-cols-2 gap-2">
            {field("seats", t("seats"), <Input id="seats" name="seats" type="number" min="0" defaultValue={initial?.seats ?? ""} className="num" />)}
            {field("seatsUsed", t("seatsUsed"), <Input id="seatsUsed" name="seatsUsed" type="number" min="0" defaultValue={initial?.seatsUsed ?? ""} className="num" />)}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-sm font-semibold sm:col-span-2">{t("ownershipSection")}</h2>
          {field(
            "ownerId",
            t("owner"),
            ownership ? (
              <NativeSelect id="ownerId" name="ownerId" defaultValue={initial?.ownerId ?? ""}>
                <option value="">{t("noOwner")}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
                ))}
              </NativeSelect>
            ) : (
              <>
                {/* Keep the current owner as-is: the plan doesn't allow changing it. */}
                <input type="hidden" name="ownerId" value={initial?.ownerId ?? ""} />
                <NativeSelect id="ownerId" disabled value={initial?.ownerId ?? ""}>
                  <option value="">{t("noOwner")}</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
                  ))}
                </NativeSelect>
              </>
            ),
            ownership ? t("ownerHint") : t("ownerLocked"),
          )}
          {field("accountEmail", t("accountEmail"), <Input id="accountEmail" name="accountEmail" type="email" defaultValue={initial?.accountEmail ?? ""} aria-invalid={!!errors.accountEmail} />)}
          {field("cancellationUrl", t("cancellationUrl"), <Input id="cancellationUrl" name="cancellationUrl" type="url" defaultValue={initial?.cancellationUrl ?? ""} placeholder="https://" aria-invalid={!!errors.cancellationUrl} />, t("cancellationHint"))}
          {field(
            "noticeDays",
            t("noticeDays"),
            <Input id="noticeDays" name="noticeDays" type="number" min={0} max={365} defaultValue={initial?.noticeDays ?? 0} aria-invalid={!!errors.noticeDays} />,
            t("noticeDaysHint"),
          )}
          {field(
            "cancelMethod",
            t("cancelMethod"),
            <NativeSelect id="cancelMethod" name="cancelMethod" defaultValue={initial?.cancelMethod ?? ""}>
              <option value="">{t("cancelMethodNone")}</option>
              {CANCEL_METHODS.map((m) => (
                <option key={m} value={m}>{t(`cancel_${m}`)}</option>
              ))}
            </NativeSelect>,
          )}
          {field("loginUrl", t("loginUrl"), <Input id="loginUrl" name="loginUrl" type="url" defaultValue={initial?.loginUrl ?? ""} placeholder="https://" aria-invalid={!!errors.loginUrl} />)}
          {field("tags", t("tags"), <Input id="tags" name="tags" defaultValue={initial?.tags.join(", ") ?? ""} placeholder={t("tagsPlaceholder")} />, t("tagsHint"))}
          <div className="sm:col-span-2">
            {field("notes", t("notes"), <Textarea id="notes" name="notes" rows={3} defaultValue={initial?.notes ?? ""} />)}
          </div>
        </section>
      </fieldset>

      {canEdit ? (
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              {tc("cancel")}
            </Button>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? t("saving") : submitLabel}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("viewOnly")}</p>
      )}
    </form>
  );
}
