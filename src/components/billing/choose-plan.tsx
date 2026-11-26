"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

interface ChoosePlanProps {
  orgName: string;
  /** Only the owner pays. Everyone else is told who to ask. */
  canPay: boolean;
  ownerName: string | null;
  /** demo: plans switch for free · stripe: real checkout · closed: payments not set up on this server. */
  mode: "demo" | "stripe" | "closed";
  cancelled: boolean;
  /** Paid, but Stripe hasn't confirmed yet: refresh until it does. */
  confirming: boolean;
  /** Had a plan before (it ended), as opposed to a brand-new workspace. */
  lapsed: boolean;
}

export function ChoosePlan({ orgName, canPay, ownerName, mode, cancelled, confirming, lapsed }: ChoosePlanProps) {
  const trpc = useTRPC();
  const router = useRouter();
  const t = useTranslations("choosePlan");
  const tp = useTranslations("plans");
  const queryClient = useQueryClient();
  const onError = (e: { message: string }) => toast.error(e.message);

  const checkout = useMutation(
    trpc.billing.checkout.mutationOptions({ onSuccess: (r) => window.location.assign(r.url), onError }),
  );
  const demo = useMutation(
    trpc.billing.demoSetPlan.mutationOptions({
      onSuccess: ({ plan }) => {
        toast.success(t("switched", { plan: plan.charAt(0) + plan.slice(1).toLowerCase() }));
        queryClient.invalidateQueries();
        router.refresh(); // the page sends a workspace with a plan on to onboarding
      },
      onError,
    }),
  );

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => router.refresh(), 3000);
    return () => clearTimeout(timer);
  }, [confirming, router]);

  const busy = checkout.isPending || demo.isPending;

  return (
    <div className="pt-8">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {lapsed ? t("headLapsed", { org: orgName }) : t("headNew", { org: orgName })}
        </h1>
        <p className="mt-3 text-muted-foreground">
          {lapsed ? t("subLapsed") : t("subNew")}
        </p>
      </div>

      <div className="mx-auto mt-6 max-w-2xl space-y-3">
        {confirming && (
          <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
            {t("confirming")}
          </p>
        )}
        {cancelled && !confirming && (
          <p role="status" className="rounded-xl border bg-muted px-4 py-3 text-sm">
            {t("cancelled")}
          </p>
        )}
        {mode === "demo" && canPay && (
          <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
            {t("demo")}
          </p>
        )}
        {mode === "closed" && (
          <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
            {t("closed")}
          </p>
        )}
        {!canPay && (
          <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
            {t("ownerOnly", { owner: ownerName ?? t("them") })}
          </p>
        )}
      </div>

      <div className="mt-10">
        <PricingCards
          renderCta={(p, interval) =>
            canPay ? (
              <button
                type="button"
                disabled={busy || confirming || mode === "closed"}
                onClick={() =>
                  mode === "demo"
                    ? demo.mutate({ plan: p.key })
                    : checkout.mutate({ plan: p.key, interval, returnTo: "choose-plan" })
                }
                className={cn(
                  buttonVariants({ variant: p.featured ? "default" : "outline", className: "mt-6 h-10 w-full" }),
                )}
              >
                {mode === "closed" ? t("comingSoon") : tp(p.cta)}
              </button>
            ) : (
              <div className="mt-6 h-10" />
            )
          }
        />
      </div>
    </div>
  );
}
