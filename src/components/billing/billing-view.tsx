"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, CreditCard, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/formatters";
import { isUpgrade, overLimits, PLAN_LIMITS, planName, type SelfServePlan } from "@/lib/plans";
import { PLANS, ULTRA, ultraContactHref } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import type { Plan } from "@/types";

type Interval = "month" | "year";

export function BillingView({ checkout, highlight }: { checkout?: "success" | "cancelled"; highlight?: Plan }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const status = useQuery(trpc.billing.status.queryOptions());
  const [interval, setInterval] = useState<Interval>("month");

  const go = (url: string) => window.location.assign(url);
  const onError = (e: { message: string }) => toast.error(e.message);
  const checkoutM = useMutation(trpc.billing.checkout.mutationOptions({ onSuccess: (r) => go(r.url), onError }));
  const portalM = useMutation(trpc.billing.portal.mutationOptions({ onSuccess: (r) => go(r.url), onError }));
  const demoM = useMutation(
    trpc.billing.demoSetPlan.mutationOptions({
      onSuccess: ({ plan }) => {
        toast.success(`You're on ${planName(plan)} now (demo, nothing charged).`);
        queryClient.invalidateQueries();
        router.refresh();
      },
      onError,
    }),
  );

  if (status.isPending) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (!status.data) return <p className="text-sm text-danger">Couldn&apos;t load billing. Reload the page.</p>;
  const s = status.data;
  const busy = checkoutM.isPending || portalM.isPending || demoM.isPending;
  const limits = PLAN_LIMITS[s.plan];
  const current = PLANS.find((p) => p.key === s.plan); // none for Ultra (contract) or no plan

  // Three cases: demo (switch freely), Stripe (checkout/portal), or real
  // accounts before Stripe is set up (paid plans not on sale yet).
  const onSale = s.stripeConfigured || s.demoPlans;

  function action(target: SelfServePlan) {
    if (s.demoPlans) return demoM.mutate({ plan: target });
    if (!s.stripeConfigured) return;
    // Already subscribed: switching and cancelling happen in Stripe's portal.
    if (s.hasStripeSubscription) return portalM.mutate();
    checkoutM.mutate({ plan: target, interval });
  }

  function label(target: SelfServePlan) {
    if (s.demoPlans) return `Switch to ${planName(target)}`;
    if (!s.stripeConfigured) return "Coming soon";
    if (s.hasStripeSubscription) return "Change in billing portal";
    return `${isUpgrade(s.plan, target) ? "Upgrade" : "Switch"} to ${planName(target)}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">One flat price for the whole team. No per-seat fees.</p>
      </div>

      {checkout === "success" && (
        <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
          Thanks! Your plan updates here as soon as Stripe confirms the payment, usually within a few seconds.
        </p>
      )}
      {checkout === "cancelled" && (
        <p role="status" className="rounded-xl border bg-muted px-4 py-3 text-sm">Checkout cancelled. Nothing was charged.</p>
      )}
      {s.demoPlans && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          Demo mode: no payments are taken. Switch plans freely to see what each one unlocks. Add the Stripe keys to .env
          to sell real subscriptions.
        </p>
      )}
      {!onSale && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          Plan changes open soon. Your current plan stays as it is until then.
        </p>
      )}

      {/* Current plan */}
      <section className="rounded-xl border bg-card p-5" aria-labelledby="current-h">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <CreditCard className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="current-h" className="text-lg font-semibold">
              {planName(s.plan)} plan
            </h2>
            <p className="text-sm text-muted-foreground">
              {s.plan === "ULTRA"
                ? "Custom contract."
                : !current
                  ? "No plan yet."
                  : s.billingInterval === "year"
                    ? `$${current.annual} a year`
                    : `$${current.monthly} a month`}
              {s.currentPeriodEnd && current && (
                <> · {s.cancelAtPeriodEnd ? "ends" : "renews"} on {formatDate(s.currentPeriodEnd, true)}</>
              )}
            </p>
            {s.billingStatus === "past_due" && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-danger">
                <AlertTriangle className="size-4" /> The last payment failed. Update the card to keep your plan.
              </p>
            )}
          </div>
          {s.canManage && s.stripeConfigured && s.hasStripeCustomer && (
            <Button variant="outline" disabled={busy} onClick={() => portalM.mutate()}>
              Invoices & payment method <ExternalLink className="size-3" />
            </Button>
          )}
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <Usage label="Subscriptions" used={s.usage.subscriptions} limit={limits.subscriptions} />
          <Usage label="Team members" used={s.usage.users} limit={limits.users} />
        </dl>
      </section>

      {/* Plans */}
      <section aria-labelledby="plans-h" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="plans-h" className="text-sm font-semibold">Plans</h2>
          <div role="group" aria-label="Billing period" className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
            {(["month", "year"] as const).map((i) => (
              <button
                key={i}
                type="button"
                aria-pressed={interval === i}
                onClick={() => setInterval(i)}
                className={cn(
                  "rounded-md px-3 py-1 text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  interval === i && "bg-muted font-medium text-foreground",
                )}
              >
                {i === "month" ? "Monthly" : "Annual (2 months free)"}
              </button>
            ))}
          </div>
        </div>

        <ul className="grid gap-3 lg:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = p.key === s.plan;
            const over = overLimits(p.key, s.usage);
            const blocked = !isUpgrade(s.plan, p.key) && (over.subscriptions || over.users);
            return (
              <li
                key={p.key}
                className={cn(
                  "flex flex-col rounded-xl border bg-card p-5",
                  isCurrent && "border-primary",
                  highlight === p.key && !isCurrent && "ring-3 ring-ring/40",
                )}
              >
                <div className="flex items-baseline justify-between">
                  <h3 className="font-semibold">{p.name}</h3>
                  <p>
                    <span className="num text-xl font-semibold">
                      ${interval === "year" ? (p.annual / 12).toFixed(p.annual ? 2 : 0) : p.monthly}
                    </span>
                    <span className="text-xs text-muted-foreground">/mo</span>
                  </p>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.limits.join(" · ")}</p>
                <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                  {p.features.slice(0, 5).map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-primary" /> {f}
                    </li>
                  ))}
                </ul>
                {blocked && !isCurrent && (
                  <p className="mt-3 text-xs text-amber-700 dark:text-warning">
                    You track {s.usage.subscriptions} subscriptions{over.users && ` and have ${s.usage.users} members`}: more than {p.name} allows. Existing data stays, but you
                    can&apos;t add more.
                  </p>
                )}
                <div className="mt-4">
                  {isCurrent ? (
                    <Button variant="outline" className="w-full" disabled>
                      Current plan
                    </Button>
                  ) : s.canManage ? (
                    <Button
                      className="w-full"
                      variant={isUpgrade(s.plan, p.key) ? "default" : "outline"}
                      disabled={busy || !onSale}
                      onClick={() => action(p.key)}
                    >
                      {label(p.key)}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <UltraNote />
        {!s.canManage && <p className="text-sm text-muted-foreground">Only the workspace owner can change the plan.</p>}
      </section>
    </div>
  );
}

function UltraNote() {
  const href = ultraContactHref();
  return (
    <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
      More than 150 people? <span className="font-medium text-foreground">{ULTRA.name}</span> comes with an annual
      contract and invoicing.{" "}
      {href ? (
        <a href={href} className="font-medium text-primary underline-offset-4 hover:underline">
          {ULTRA.cta}
        </a>
      ) : (
        "Contact details coming soon."
      )}
    </p>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  const finite = Number.isFinite(limit);
  const pct = finite ? Math.min(100, (used / limit) * 100) : 0;
  const over = finite && used > limit;
  return (
    <div>
      <dt className="flex justify-between text-sm">
        <span>{label}</span>
        <span className={cn("num", over ? "text-danger" : "text-muted-foreground")}>
          {used} / {finite ? limit : "unlimited"}
        </span>
      </dt>
      <dd className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", over ? "bg-danger" : "bg-primary")}
          style={{ width: finite ? `${pct}%` : "100%", opacity: finite ? 1 : 0.25 }}
        />
      </dd>
    </div>
  );
}
