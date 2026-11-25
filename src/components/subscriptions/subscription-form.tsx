"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useOrganization } from "@/hooks/use-organization";
import { CYCLE_LABEL, STATUS_LABEL } from "@/lib/formatters";
import { subscriptionInput, type SubscriptionInput } from "@/lib/validators";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES, type SubscriptionDTO } from "@/types";

const toDateInput = (d: Date | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

type Errors = Partial<Record<keyof SubscriptionInput, string>>;

interface Props {
  initial?: SubscriptionDTO;
  submitLabel: string;
  pending: boolean;
  onSubmit: (data: ReturnType<typeof subscriptionInput.parse>) => void;
  onCancel?: () => void;
}

export function SubscriptionForm({ initial, submitLabel, pending, onSubmit, onCancel }: Props) {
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
          <h2 className="text-sm font-semibold sm:col-span-2">Service</h2>
          {field("name", "Name", <Input id="name" name="name" defaultValue={initial?.name} placeholder="e.g. Slack" required aria-invalid={!!errors.name} />, "Known tools get their logo, website and cancel link filled in.")}
          {field("website", "Website", <Input id="website" name="website" type="url" defaultValue={initial?.website ?? ""} placeholder="https://" aria-invalid={!!errors.website} />)}
          {field(
            "categoryId",
            "Category",
            <NativeSelect id="categoryId" name="categoryId" defaultValue={initial?.categoryId ?? ""}>
              <option value="">Auto / none</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </NativeSelect>,
          )}
          {field(
            "status",
            "Status",
            <NativeSelect id="status" name="status" defaultValue={initial?.status ?? "ACTIVE"}>
              {SUBSCRIPTION_STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </NativeSelect>,
          )}
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <h2 className="text-sm font-semibold sm:col-span-3">Cost</h2>
          {field("amount", "Amount", <Input id="amount" name="amount" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={initial?.amount ?? ""} className="num" required aria-invalid={!!errors.amount} />)}
          {field("currency", "Currency", <Input id="currency" name="currency" defaultValue={initial?.currency ?? "USD"} maxLength={3} className="num uppercase" aria-invalid={!!errors.currency} />)}
          {field(
            "billingCycle",
            "Billing cycle",
            <NativeSelect id="billingCycle" name="billingCycle" defaultValue={initial?.billingCycle ?? "MONTHLY"}>
              {BILLING_CYCLES.map((c) => (
                <option key={c} value={c}>{CYCLE_LABEL[c]}</option>
              ))}
            </NativeSelect>,
          )}
          {field("nextRenewalDate", "Next renewal", <Input id="nextRenewalDate" name="nextRenewalDate" type="date" defaultValue={toDateInput(initial?.nextRenewalDate)} />)}
          {field("lastPaymentDate", "Last payment", <Input id="lastPaymentDate" name="lastPaymentDate" type="date" defaultValue={toDateInput(initial?.lastPaymentDate)} />)}
          <div className="grid grid-cols-2 gap-2">
            {field("seats", "Seats", <Input id="seats" name="seats" type="number" min="0" defaultValue={initial?.seats ?? ""} className="num" />)}
            {field("seatsUsed", "Used", <Input id="seatsUsed" name="seatsUsed" type="number" min="0" defaultValue={initial?.seatsUsed ?? ""} className="num" />)}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-sm font-semibold sm:col-span-2">Ownership & access</h2>
          {field(
            "ownerId",
            "Owner",
            ownership ? (
              <NativeSelect id="ownerId" name="ownerId" defaultValue={initial?.ownerId ?? ""}>
                <option value="">No owner</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
                ))}
              </NativeSelect>
            ) : (
              <>
                {/* Keep the current owner as-is: the plan doesn't allow changing it. */}
                <input type="hidden" name="ownerId" value={initial?.ownerId ?? ""} />
                <NativeSelect id="ownerId" disabled value={initial?.ownerId ?? ""}>
                  <option value="">No owner</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
                  ))}
                </NativeSelect>
              </>
            ),
            ownership ? "Who can answer: do we still need this?" : "Team ownership is on the Starter and Pro plans.",
          )}
          {field("accountEmail", "Account email", <Input id="accountEmail" name="accountEmail" type="email" defaultValue={initial?.accountEmail ?? ""} aria-invalid={!!errors.accountEmail} />)}
          {field("cancellationUrl", "Cancellation link", <Input id="cancellationUrl" name="cancellationUrl" type="url" defaultValue={initial?.cancellationUrl ?? ""} placeholder="https://" aria-invalid={!!errors.cancellationUrl} />, "Saves the 7-click hunt when it's time to cancel.")}
          {field("loginUrl", "Login link", <Input id="loginUrl" name="loginUrl" type="url" defaultValue={initial?.loginUrl ?? ""} placeholder="https://" aria-invalid={!!errors.loginUrl} />)}
          {field("tags", "Tags", <Input id="tags" name="tags" defaultValue={initial?.tags.join(", ") ?? ""} placeholder="client-x, marketing" />, "Comma separated.")}
          <div className="sm:col-span-2">
            {field("notes", "Notes", <Textarea id="notes" name="notes" rows={3} defaultValue={initial?.notes ?? ""} />)}
          </div>
        </section>
      </fieldset>

      {canEdit ? (
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : submitLabel}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">You have view-only access.</p>
      )}
    </form>
  );
}
