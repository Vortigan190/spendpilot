import Link from "next/link";
import { Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { planName, requiredPlan, upgradeMessage, type Feature } from "@/lib/plans";
import { cn } from "@/lib/utils";

/** Shown in place of a feature the current plan doesn't include. */
export function UpgradePrompt({
  feature,
  pitch,
  compact,
  className,
}: {
  feature: Feature;
  /** One line on what the feature would do for them. */
  pitch?: string;
  compact?: boolean;
  className?: string;
}) {
  const plan = planName(requiredPlan(feature));
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-xl border border-dashed bg-card text-center",
        compact ? "gap-2 px-4 py-5" : "gap-3 px-6 py-14",
        className,
      )}
    >
      <span className="flex size-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Lock className="size-4" />
      </span>
      <p className="font-medium">{upgradeMessage(feature)}</p>
      {pitch && !compact && <p className="max-w-md text-sm text-muted-foreground">{pitch}</p>}
      <Link href="/settings/billing" className={buttonVariants({ size: compact ? "sm" : "default" })}>
        See {plan}
      </Link>
    </div>
  );
}
