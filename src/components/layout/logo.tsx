import { cn } from "@/lib/utils";

/** Compass needle over a coin: "pilot" + "$". */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="white" strokeOpacity=".35" strokeWidth="1.5" />
      <path d="M16 6.5 19 16l-3 9.5L13 16z" fill="white" />
      <circle cx="16" cy="16" r="2" className="fill-primary" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>SpendPilot</span>
    </span>
  );
}
