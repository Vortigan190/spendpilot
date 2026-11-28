import { cn } from "@/lib/utils";

/**
 * The mark: an orange tile with a thick outline. On paper the outline is ink,
 * on the night surfaces (`tone="ink"`) it is white.
 */
export function LogoMark({ className, tone = "paper" }: { className?: string; tone?: "paper" | "ink" }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-[1.875rem] shrink-0 rounded-[9px] border-2 bg-orange", tone === "ink" ? "border-white" : "border-ink", className)}
    />
  );
}

/** The mark and the name, set in the condensed display face. */
export function Logo({ className, tone = "paper" }: { className?: string; tone?: "paper" | "ink" }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", tone === "ink" && "text-white", className)}>
      <LogoMark tone={tone} />
      <span className="display text-[1.625rem] leading-none">SpendPilot</span>
    </span>
  );
}
