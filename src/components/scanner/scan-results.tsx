"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { SubscriptionLogo } from "@/components/subscriptions/subscription-logo";
import { Button } from "@/components/ui/button";
import { CYCLE_SHORT, formatDate, formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import type { SubscriptionDTO } from "@/types";

function ConfidenceBadge({ value }: { value: number | null }) {
  const v = value ?? 0;
  const [label, style] =
    v >= 0.85
      ? ["High", "bg-success/10 text-success"]
      : v >= 0.6
        ? ["Medium", "bg-warning/15 text-amber-700 dark:text-warning"]
        : ["Low", "bg-muted text-muted-foreground"];
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", style)} title={`${Math.round(v * 100)}% confidence`}>
      {label}
    </span>
  );
}

/** Scanner results waiting for a person: confirm imports them, dismiss hides them for good. */
export function ScanResults({ pending, canEdit }: { pending: SubscriptionDTO[]; canEdit: boolean }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const selected = pending.filter((p) => !unchecked.has(p.id));
  const monthly = selected.reduce((s, p) => s + p.monthlyCost, 0);

  const resolve = useMutation(
    trpc.subscription.resolvePending.mutationOptions({
      onSuccess: (res, vars) => {
        toast.success(`${vars.accept ? "Imported" : "Dismissed"} ${res.count} subscription${res.count === 1 ? "" : "s"}`);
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
        Nothing waiting for review. New finds from the next scan show up here.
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
          We found {pending.length} subscription{pending.length === 1 ? "" : "s"} totaling{" "}
          <span className="num text-primary">{formatMoney(pending.reduce((s, p) => s + p.monthlyCost, 0))}</span>/month
        </p>
        <p className="mt-1 text-sm text-muted-foreground">Untick anything that isn&apos;t yours, then import the rest.</p>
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
                aria-label={`Include ${p.name}`}
              />
              <SubscriptionLogo name={p.name} logoUrl={p.logoUrl} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block text-xs text-muted-foreground">
                  Receipt from {formatDate(p.lastPaymentDate)}
                  {p.nextRenewalDate && <> · renews {formatDate(p.nextRenewalDate)}</>}
                </span>
              </span>
              <ConfidenceBadge value={p.confidence} />
              <span className="num w-28 text-right text-sm font-medium">
                {formatMoney(p.amount, p.currency, { cents: true })}
                <span className="text-xs font-normal text-muted-foreground">{CYCLE_SHORT[p.billingCycle]}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      {canEdit ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t p-4">
          <span className="mr-auto text-sm text-muted-foreground">
            Selected: <span className="num font-medium text-foreground">{formatMoney(monthly)}</span>/mo
          </span>
          <Button
            variant="outline"
            disabled={resolve.isPending || selected.length === 0}
            onClick={() => resolve.mutate({ ids: selected.map((p) => p.id), accept: false })}
          >
            <X /> Dismiss selected
          </Button>
          <Button
            disabled={resolve.isPending || selected.length === 0}
            onClick={() => resolve.mutate({ ids: selected.map((p) => p.id), accept: true })}
          >
            <Check /> Import selected ({selected.length})
          </Button>
        </div>
      ) : (
        <p className="border-t p-4 text-sm text-muted-foreground">
          Ask an editor to import these. <Link href="/subscriptions" className="text-primary hover:underline">View subscriptions</Link>
        </p>
      )}
    </div>
  );
}
