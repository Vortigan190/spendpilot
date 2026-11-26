"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type BudgetLevel = "ok" | "warning" | "over";

const TONE: Record<BudgetLevel, string> = {
  ok: "bg-primary",
  warning: "bg-warning",
  over: "bg-danger",
};

/** Spent so far (solid), committed by the end (faint), and the alert threshold (tick). */
export function BudgetBar({
  ratio,
  committedRatio,
  warnAt,
  level,
  thin,
}: {
  ratio: number;
  committedRatio: number;
  warnAt: number;
  level: BudgetLevel;
  thin?: boolean;
}) {
  const t = useTranslations("budgets");
  const pct = (n: number) => `${Math.min(100, Math.max(0, n * 100))}%`;
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={`${Math.round(ratio * 100)}%`}
      className={cn("relative overflow-hidden rounded-full bg-muted", thin ? "h-1.5" : "h-2.5")}
    >
      {committedRatio > ratio && (
        <span className={cn("absolute inset-y-0 left-0 opacity-25", TONE[level])} style={{ width: pct(committedRatio) }} />
      )}
      <span className={cn("absolute inset-y-0 left-0 rounded-full", TONE[level])} style={{ width: pct(ratio) }} />
      {warnAt < 100 && (
        <span
          aria-hidden
          title={t("warnMark", { pct: warnAt })}
          className="absolute inset-y-0 w-px bg-foreground/40"
          style={{ left: `${warnAt}%` }}
        />
      )}
    </div>
  );
}

const BADGE: Record<BudgetLevel | "willExceed", string> = {
  ok: "bg-success/15 text-emerald-800 dark:text-success",
  warning: "bg-warning/15 text-amber-800 dark:text-warning",
  over: "bg-danger/15 text-danger",
  willExceed: "bg-warning/15 text-amber-800 dark:text-warning",
};

export function BudgetBadge({ level, willExceed }: { level: BudgetLevel; willExceed: boolean }) {
  const t = useTranslations("budgets");
  const key = level === "ok" && willExceed ? "willExceed" : level;
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", BADGE[key])}>
      {key === "willExceed" ? t("willExceed") : t(`level${key}`)}
    </span>
  );
}
