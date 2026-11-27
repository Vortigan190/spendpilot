"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export const TONE_COLOR: Record<string, string> = {
  green: "var(--success)",
  yellow: "#eab308",
  orange: "#f97316",
  red: "var(--danger)",
};

/** Circular 0-100 gauge with the letter grade in the middle. */
export function HealthScoreRing({
  score,
  grade,
  tone,
  size = 120,
  className,
}: {
  score: number;
  grade: string;
  tone: string;
  size?: number;
  className?: string;
}) {
  const t = useTranslations("health");
  const stroke = size / 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={t("ringAria", { score, grade })}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={TONE_COLOR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-semibold" style={{ fontSize: size / 4, color: TONE_COLOR[tone] }}>
          {grade}
        </span>
        {/* Smaller inside a small ring, so "100/100" never touches the stroke. */}
        <span className="num text-muted-foreground" style={{ fontSize: Math.min(12, size / 6.2) }}>
          {score}/100
        </span>
      </div>
    </div>
  );
}
