"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Inbox, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { ScanProgress } from "@/components/scanner/scan-progress";
import { ScanResults } from "@/components/scanner/scan-results";
import { InvitePanel } from "@/components/team/invite-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { hasFeature, PLAN_LIMITS, planName } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

type Step = "connect" | "review" | "invite";
const STEPS: { key: Step; label: string }[] = [
  { key: "connect", label: "Find subscriptions" },
  { key: "review", label: "Check what we found" },
  { key: "invite", label: "Invite your team" },
];

export function OnboardingWizard() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>("connect");
  const org = useQuery(trpc.organization.current.queryOptions());
  const scanner = useQuery(trpc.scanner.status.queryOptions());
  const billing = useQuery(trpc.billing.status.queryOptions());
  const onError = (e: { message: string }) => toast.error(e.message);

  const scan = useMutation(
    trpc.scanner.scan.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.scanner.status.pathFilter());
        setStep("review");
      },
      onError,
    }),
  );
  const connectDemo = useMutation(
    trpc.scanner.connectDemo.mutationOptions({ onSuccess: ({ id }) => scan.mutate({ connectionId: id }), onError }),
  );
  const unlock = useMutation(
    trpc.billing.demoSetPlan.mutationOptions({
      onSuccess: () => {
        toast.success("Starter unlocked for this demo workspace. Nothing was charged.");
        queryClient.invalidateQueries();
      },
      onError,
    }),
  );
  const finish = useMutation(
    trpc.organization.completeOnboarding.mutationOptions({
      onSuccess: () => router.push("/dashboard?welcome=1"),
      onError,
    }),
  );

  if (org.isPending || scanner.isPending || billing.isPending) return <Skeleton className="mt-8 h-80 w-full rounded-2xl" />;
  if (!org.data || !scanner.data || !billing.data) return <p className="mt-8 text-sm text-danger">Couldn&apos;t load your workspace. Reload the page.</p>;

  const plan = org.data.plan;
  const canScan = hasFeature(plan, "emailScanner");
  const isOwner = org.data.me.role === "OWNER";
  const index = STEPS.findIndex((s) => s.key === step);
  const busy = scan.isPending || connectDemo.isPending;

  return (
    <div className="pt-6">
      <ol className="mb-8 flex gap-2" aria-label="Setup steps">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex-1">
            <div className={cn("h-1 rounded-full", i <= index ? "bg-primary" : "bg-muted")} />
            <p className={cn("mt-2 text-xs", i === index ? "font-medium text-foreground" : "text-muted-foreground")}>
              <span className="num">Step {i + 1}</span>
              <span className="hidden sm:inline"> · {s.label}</span>
            </p>
          </li>
        ))}
      </ol>

      {step === "connect" && (
        <section className="space-y-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Connect your email to find subscriptions automatically</h1>
            <p className="mt-2 text-muted-foreground">We scan for receipts only. No email content is stored.</p>
          </div>

          {busy ? (
            <ScanProgress />
          ) : canScan ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <a
                href="/api/scanner/connect"
                aria-disabled={!scanner.data.googleConfigured}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border bg-card p-5 transition-colors hover:border-primary/40",
                  !scanner.data.googleConfigured && "pointer-events-none opacity-50",
                )}
              >
                <Mail className="size-5 text-primary" />
                <span className="font-medium">Connect Gmail</span>
                <span className="text-sm text-muted-foreground">
                  {scanner.data.googleConfigured ? "Read-only access to receipts." : "Not set up on this server yet."}
                </span>
              </a>
              {scanner.data.sampleInbox && (
                <button
                  type="button"
                  onClick={() => connectDemo.mutate()}
                  className="flex flex-col gap-2 rounded-xl border bg-card p-5 text-left transition-colors hover:border-primary/40"
                >
                  <Inbox className="size-5 text-primary" />
                  <span className="font-medium">Try it with a sample inbox</span>
                  <span className="text-sm text-muted-foreground">11 example emails, so you can see a scan without real mail.</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
              <Lock className="size-5 shrink-0 text-muted-foreground" />
              <p className="flex-1 text-sm">
                Email scanning is on the Starter plan: $19 a month for the whole team.
                {billing.data.demoPlans && " In this demo you can unlock it without paying."}
              </p>
              {billing.data.demoPlans ? (
                <Button disabled={!isOwner || unlock.isPending} onClick={() => unlock.mutate({ plan: "STARTER" })}>
                  Unlock Starter (demo)
                </Button>
              ) : (
                <a href="/settings/billing" className={buttonVariants({ variant: "outline" })}>
                  See plans
                </a>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setStep("invite")}
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            I&apos;ll add them manually <ArrowRight className="size-3.5" />
          </button>
        </section>
      )}

      {step === "review" && (
        <section className="space-y-6">
          <h1 className="text-3xl font-semibold tracking-tight">Here&apos;s what we found</h1>
          <ScanResults pending={scanner.data.pending} canEdit />
          <Button onClick={() => setStep("invite")}>
            Continue <ArrowRight />
          </Button>
        </section>
      )}

      {step === "invite" && (
        <section className="space-y-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Invite your team</h1>
            <p className="mt-2 text-muted-foreground">
              Optional. They&apos;ll see what the team pays for, and editors can add the tools you don&apos;t know about.
            </p>
          </div>
          {PLAN_LIMITS[plan].users > 1 ? (
            <InvitePanel myRole={org.data.me.role} />
          ) : (
            <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
              The {planName(plan)} plan is for one person. Starter adds up to {PLAN_LIMITS.STARTER.users} people for one flat
              price.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={finish.isPending} onClick={() => finish.mutate()}>
              {finish.isPending ? "Opening your dashboard…" : "Go to my dashboard"} <ArrowRight />
            </Button>
            <span className="text-sm text-muted-foreground">You can invite people later from Team.</span>
          </div>
        </section>
      )}
    </div>
  );
}
