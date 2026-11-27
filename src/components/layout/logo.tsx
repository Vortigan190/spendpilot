import { cn } from "@/lib/utils";

/**
 * Compass needle over a coin: "pilot" + money. The coin's rim is ticked like
 * the edge of a compass card. `tone="ink"` is for dark surfaces.
 */
export function LogoMark({ className, tone = "paper" }: { className?: string; tone?: "paper" | "ink" }) {
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="7" className={tone === "ink" ? "fill-[#3d55cc]" : "fill-primary"} />
      <circle cx="16" cy="16" r="9.5" fill="none" stroke="white" strokeOpacity=".4" strokeWidth="1" />
      {ticks.map((a) => (
        <line key={a} x1="16" y1="4.6" x2="16" y2={a % 90 === 0 ? 6.4 : 5.6} stroke="white" strokeOpacity=".55" strokeWidth=".8" transform={`rotate(${a} 16 16)`} />
      ))}
      <path d="M16 7.5 18.6 16 16 24.5 13.4 16z" fill="white" />
      <circle cx="16" cy="16" r="1.7" className={tone === "ink" ? "fill-[#3d55cc]" : "fill-primary"} />
    </svg>
  );
}

export function Logo({ className, tone = "paper" }: { className?: string; tone?: "paper" | "ink" }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight", tone === "ink" && "text-white", className)}>
      <LogoMark tone={tone} />
      <span>SpendPilot</span>
    </span>
  );
}
