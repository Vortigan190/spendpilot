"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const STYLE: Record<string, string> = {
  ACTIVE: "bg-success/10 text-success",
  TRIAL: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  PAST_DUE: "bg-danger/10 text-danger",
  CANCELLED: "bg-muted text-muted-foreground",
  PAUSED: "bg-muted text-muted-foreground",
  PENDING_REVIEW: "bg-warning/15 text-amber-700 dark:text-warning",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations("status");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        STYLE[status],
        className,
      )}
    >
      {t.has(status) ? t(status) : status}
    </span>
  );
}
