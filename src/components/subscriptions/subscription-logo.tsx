"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Vendor favicon with an initial-letter fallback when it fails to load. */
export function SubscriptionLogo({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const base = cn(
    "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white",
    className,
  );
  if (!logoUrl || failed) {
    return (
      <span className={cn(base, "bg-accent text-xs font-semibold text-accent-foreground")} aria-hidden>
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <span className={base} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny remote favicons, no optimization needed */}
      <img src={logoUrl} alt="" className="size-5" loading="lazy" onError={() => setFailed(true)} />
    </span>
  );
}
