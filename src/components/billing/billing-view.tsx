"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { AlertTriangle, Check, CreditCard, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/i18n/use-format";
import { isUpgrade, overLimits, PLAN_LIMITS, type SelfServePlan } from "@/lib/plans";
import { PLANS, ULTRA, ultraContactHref } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import type { Plan } from "@/types";

type Interval = "month" | "year";

/** Prices are in euro: SpendPilot is sold to Italian and European teams. */
const CURRENCY = "EUR";

/** "Solo", "Starter"… and "No plan" in the reader's language. */
function usePlanName() {
  const t = useTranslations("plans");
  return (plan: Plan) => (plan === "FREE" ? t("noPlan") : plan.charAt(0) + plan.slice(1).toLowerCase());
}

export function BillingView({ checkout, highlight }: { checkout?: "success" | "cancelled"; highlight?: Plan }) {
  const trpc = useTRPC();
  const router = useRouter();
  const t = useTranslations("billing");
  const tp = useTranslations("plans");
  const f = useFormat();
  const planName = usePlanName();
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
        toast.success(t("switched", { plan: planName(plan) }));
        queryClient.invalidateQueries();
        router.refresh();
      },
      onError,
    }),
  );

  if (status.isPending) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (!status.data) return <p className="text-sm text-danger">{t("loadError")}</p>;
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
    if (s.demoPlans) return t("switchTo", { plan: planName(target) });
    if (!s.stripeConfigured) return t("comingSoon");
    if (s.hasStripeSubscription) return t("changeInPortal");
    return isUpgrade(s.plan, target) ? t("upgradeTo", { plan: planName(target) }) : t("switchTo", { plan: planName(target) });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {checkout === "success" && (
        <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
          {t("thanks")}
        </p>
      )}
      {checkout === "cancelled" && (
        <p role="status" className="rounded-xl border bg-muted px-4 py-3 text-sm">
          {t("cancelled")}
        </p>
      )}
      {s.demoPlans && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">{t("demo")}</p>
      )}
      {!onSale && <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">{t("closed")}</p>}

      {/* Current plan */}
      <section className="rounded-xl border bg-card p-5" aria-labelledby="current-h">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <CreditCard className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="current-h" className="text-lg font-semibold">
              {t("currentPlan", { plan: planName(s.plan) })}
            </h2>
            <p className="text-sm text-muted-foreground">
              {s.plan === "ULTRA"
                ? t("customContract")
                : !current
                  ? t("noPlanYet")
                  : s.billingInterval === "year"
                    ? t("perYear", { amount: f.money(current.annual, CURRENCY) })
                    : t("perMonth", { amount: f.money(current.monthly, CURRENCY) })}
              {s.currentPeriodEnd && current && (
                <>
                  {" · "}
                  {s.cancelAtPeriodEnd
                    ? t("endsOn", { date: f.day(s.currentPeriodEnd, true) })
                    : t("renewsOn", { date: f.day(s.currentPeriodEnd, true) })}
                </>
              )}
            </p>
            {s.billingStatus === "past_due" && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-danger">
                <AlertTriangle className="size-4" /> {t("pastDue")}
              </p>
            )}
          </div>
          {s.canManage && s.stripeConfigured && s.hasStripeCustomer && (
            <Button variant="outline" disabled={busy} onClick={() => portalM.mutate()}>
              {t("portal")} <ExternalLink className="size-3" />
            </Button>
          )}
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <Usage label={t("usageSubs")} used={s.usage.subscriptions} limit={limits.subscriptions} />
          <Usage label={t("usageMembers")} used={s.usage.users} limit={limits.users} />
        </dl>
      </section>

      {/* Plans */}
      <section aria-labelledby="plans-h" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="plans-h" className="text-sm font-semibold">
            {t("plans")}
          </h2>
          <div role="group" aria-label={tp("billingPeriod")} className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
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
                {i === "month" ? tp("monthly") : tp("annualTwoFree")}
              </button>
            ))}
          </div>
        </div>

        <ul className="grid gap-3 lg:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = p.key === s.plan;
            const over = overLimits(p.key, s.usage);
            const blocked = !isUpgrade(s.plan, p.key) && (over.subscriptions || over.users);
            const perMonth = interval === "year" ? p.annual / 12 : p.monthly;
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
                      {f.money(perMonth, CURRENCY, { cents: perMonth % 1 !== 0 })}
                    </span>
                    <span className="text-xs text-muted-foreground">{tp("perMonth")}</span>
                  </p>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.limits.map((k) => tp(k)).join(" · ")}</p>
                <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                  {p.features.slice(0, 5).map((k) => (
                    <li key={k} className="flex gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-primary" /> {tp(k)}
                    </li>
                  ))}
                </ul>
                {blocked && !isCurrent && (
                  <p className="mt-3 text-xs text-amber-700 dark:text-warning">
                    {t("overLimit", { subs: s.usage.subscriptions, users: s.usage.users, plan: p.name })}
                  </p>
                )}
                <div className="mt-4">
                  {isCurrent ? (
                    <Button variant="outline" className="w-full" disabled>
                      {t("currentPlanBtn")}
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
        {!s.canManage && <p className="text-sm text-muted-foreground">{t("ownerOnly")}</p>}
      </section>
    </div>
  );
}

function UltraNote() {
  const t = useTranslations("billing");
  const href = ultraContactHref();
  return (
    <p className="rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground">
      {t.rich("ultraNote", { b: (c) => <span className="font-medium text-foreground">{c}</span> })}{" "}
      {href ? (
        <a href={href} className="font-medium text-primary underline-offset-4 hover:underline">
          {t("contactUs")}
        </a>
      ) : (
        t("contactSoon")
      )}
    </p>
  );
}

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  const t = useTranslations("billing");
  const finite = Number.isFinite(limit);
  const pct = finite ? Math.min(100, (used / limit) * 100) : 0;
  const over = finite && used > limit;
  return (
    <div>
      <dt className="flex justify-between text-sm">
        <span>{label}</span>
        <span className={cn("num", over ? "text-danger" : "text-muted-foreground")}>
          {used} / {finite ? limit : t("unlimited")}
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
