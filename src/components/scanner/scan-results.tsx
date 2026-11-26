"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/i18n/use-format";
import { dominantCurrency } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import type { SubscriptionDTO } from "@/types";

function ConfidenceBadge({ value }: { value: number | null }) {
  const t = useTranslations("scanner");
  const v = value ?? 0;
  const [key, style] =
    v >= 0.85
      ? ["confHigh", "bg-success/10 text-success"]
      : v >= 0.6
        ? ["confMedium", "bg-warning/15 text-amber-700 dark:text-warning"]
        : ["confLow", "bg-muted text-muted-foreground"];
  return (
    <span
      className={cn("rounded-full px-2 py-0.5 text-xs font-medium", style)}
      title={t("confTitle", { percent: Math.round(v * 100) })}
    >
      {t(key)}
    </span>
  );
}

/** Scanner results waiting for a person: confirm imports them, dismiss hides them for good. */
export function ScanResults({ pending, canEdit }: { pending: SubscriptionDTO[]; canEdit: boolean }) {
  const trpc = useTRPC();
  const t = useTranslations("scanner");
  const ts = useTranslations("subs");
  const tcs = useTranslations("cycleShort");
  const f = useFormat();
  const queryClient = useQueryClient();
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const selected = pending.filter((p) => !unchecked.has(p.id));
  const monthly = selected.reduce((s, p) => s + p.monthlyCost, 0);
  const currency = dominantCurrency(pending);

  const resolve = useMutation(
    trpc.subscription.resolvePending.mutationOptions({
      onSuccess: (res, vars) => {
        toast.success(ts(vars.accept ? "imported" : "dismissed", { count: res.count }));
        setUnchecked(new Set());
        queryClient.invalidateQueries(trpc.scanner.status.pathFilter());
        queryClient.invalidateQueries(trpc.subscription.pathFilter());
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  if (pending.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-card px-6 py-10 text-center text-sm text-muted-foreground">
        {t("nothingWaiting")}
      </div>
    );
  }

  const toggle = (id: string) =>
    setUnchecked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="rounded-xl border bg-card">
      <div className="border-b p-5">
        <p className="text-lg font-semibold">
          {t.rich("foundTotal", {
            count: pending.length,
            amount: () => (
              <span className="num text-primary">
                {f.money(
                  pending.reduce((s, p) => s + p.monthlyCost, 0),
                  currency,
                )}
              </span>
            ),
          })}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t("untick")}</p>
      </div>

      <ul className="divide-y">
        {pending.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-center gap-3 px-5 py-3 hover:bg-muted/40">
              <input
                type="checkbox"
                checked={!unchecked.has(p.id)}
                onChange={() => toggle(p.id)}
                disabled={!canEdit}
                className="size-4 accent-primary"
                aria-label={t("include", { name: p.name })}
              />
              <SubscriptionLogo name={p.name} logoUrl={p.logoUrl} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {t("receiptFrom", { date: f.day(p.lastPaymentDate) })}
                  {p.nextRenewalDate && <> · {t("renewsOn", { date: f.day(p.nextRenewalDate) })}</>}
                </span>
              </span>
              <ConfidenceBadge value={p.confidence} />
              <span className="num w-28 text-right text-sm font-medium">
                {f.money(p.amount, p.currency, { cents: true })}
                <span className="text-xs font-normal text-muted-foreground">{tcs(p.billingCycle)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      {canEdit ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t p-4">
          <span className="mr-auto text-sm text-muted-foreground">
            {t.rich("selectedTotal", {
              amount: () => <span className="num font-medium text-foreground">{f.money(monthly, currency)}</span>,
            })}
          </span>
          <Button
            variant="outline"
            disabled={resolve.isPending || selected.length === 0}
            onClick={() => resolve.mutate({ ids: selected.map((p) => p.id), accept: false })}
          >
            <X /> {t("dismissSelected")}
          </Button>
          <Button
            disabled={resolve.isPending || selected.length === 0}
            onClick={() => resolve.mutate({ ids: selected.map((p) => p.id), accept: true })}
          >
            <Check /> {t("importSelected", { count: selected.length })}
          </Button>
        </div>
      ) : (
        <p className="border-t p-4 text-sm text-muted-foreground">
          {t("askEditor")}{" "}
          <Link href="/subscriptions" className="text-primary hover:underline">
            {t("viewSubscriptions")}
          </Link>
        </p>
      )}
    </div>
  );
}
