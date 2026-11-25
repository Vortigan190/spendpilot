"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { buttonVariants } from "@/components/ui/button";
import { planName } from "@/lib/plans";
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
  const queryClient = useQueryClient();
  const onError = (e: { message: string }) => toast.error(e.message);

  const checkout = useMutation(
    trpc.billing.checkout.mutationOptions({ onSuccess: (r) => window.location.assign(r.url), onError }),
  );
  const demo = useMutation(
    trpc.billing.demoSetPlan.mutationOptions({
      onSuccess: ({ plan }) => {
        toast.success(`You're on ${planName(plan)} (demo, nothing charged).`);
        queryClient.invalidateQueries();
        router.refresh(); // the page sends a workspace with a plan on to onboarding
      },
      onError,
    }),
  );

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => router.refresh(), 3000);
    return () => clearTimeout(t);
  }, [confirming, router]);

  const busy = checkout.isPending || demo.isPending;

  return (
    <div className="pt-8">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {lapsed ? `${orgName} needs a plan again` : `Choose a plan for ${orgName}`}
        </h1>
        <p className="mt-3 text-muted-foreground">
          {lapsed
            ? "Your subscription ended. Everything you tracked is still here: pick a plan to open it again."
            : "One flat price for the workspace, never per seat. Change or cancel any time from Billing."}
        </p>
      </div>

      <div className="mx-auto mt-6 max-w-2xl space-y-3">
        {confirming && (
          <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm">
            Payment received. Waiting for Stripe to confirm it: this page moves on by itself in a few seconds.
          </p>
        )}
        {cancelled && !confirming && (
          <p role="status" className="rounded-xl border bg-muted px-4 py-3 text-sm">
            Checkout cancelled. Nothing was charged.
          </p>
        )}
        {mode === "demo" && canPay && (
          <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
            Demo mode: no payment is taken. Pick any plan to continue.
          </p>
        )}
        {mode === "closed" && (
          <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
            Payments aren&apos;t open on this server yet. Check back soon.
          </p>
        )}
        {!canPay && (
          <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
            Only the workspace owner can choose the plan. Ask {ownerName ?? "them"} to pick one, then reload this page.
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
                {mode === "closed" ? "Coming soon" : p.cta}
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
