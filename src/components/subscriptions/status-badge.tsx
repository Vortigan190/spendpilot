"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const STYLE: Record<string, string> = {
  ACTIVE: "bg-mint text-ink",
  TRIAL: "bg-lilac text-ink",
  PAST_DUE: "bg-rose text-ink",
  CANCELLED: "bg-sand text-ink",
  PAUSED: "bg-white text-ink",
  PENDING_REVIEW: "bg-sun text-ink",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations("status");
  return (
    <span
      className={cn(
        "stamp",
        STYLE[status],
        className,
      )}
    >
      {t.has(status) ? t(status) : status}
    </span>
  );
}
