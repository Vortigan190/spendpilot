import { cn } from "@/lib/utils";

/**
 * The mark: a midnight-blue square with the initial in the serif. On midnight
 * surfaces (`tone="ink"`) the square is white and the letter blue.
 */
export function LogoMark({ className, tone = "paper" }: { className?: string; tone?: "paper" | "ink" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "display inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-xl leading-none font-semibold",
        tone === "ink" ? "bg-white text-[#0b1f3a]" : "bg-primary text-primary-foreground",
        className,
      )}
    >
      S
    </span>
  );
}

/** The name, set in the serif: no symbol beside it, like the head of a statement. */
export function Logo({ className, tone = "paper" }: { className?: string; tone?: "paper" | "ink" }) {
  return (
    <span className={cn("display text-[1.6875rem] leading-none font-semibold", tone === "ink" && "text-white", className)}>SpendPilot</span>
  );
}
