"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { isPluralFeature, planName, requiredPlan, type Feature } from "@/lib/plans";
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
  const t = useTranslations("plans");
  const tf = useTranslations("feature");
  const required = requiredPlan(feature);
  const plan = planName(required);
  // "Renewal alerts are…" takes a plural verb; most features are singular.
  const message =
    required === "STARTER"
      ? t(isPluralFeature(feature) ? "onStarterAndProPlural" : "onStarterAndPro", { feature: tf(feature) })
      : t("onPlan", { feature: tf(feature), plan });
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-2xl border-2 border-dashed bg-card text-center",
        compact ? "gap-2 px-4 py-5" : "gap-3 px-6 py-14",
        className,
      )}
    >
      <span className="flex size-9 items-center justify-center rounded-full border-2 border-line bg-sun text-ink">
        <Lock className="size-4" />
      </span>
      <p className="font-medium">{message}</p>
      {pitch && !compact && <p className="max-w-md text-sm text-muted-foreground">{pitch}</p>}
      <Link href="/settings/billing" className={buttonVariants({ size: compact ? "sm" : "default" })}>
        {t("see", { plan })}
      </Link>
    </div>
  );
}
