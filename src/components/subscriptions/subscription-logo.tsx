"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const TILES = ["bg-orange text-ink", "bg-sun text-ink", "bg-pink text-ink", "bg-violet text-white", "bg-ink text-sun"] as const;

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
    "flex size-[2.375rem] shrink-0 items-center justify-center overflow-hidden rounded-[11px] border-2 border-ink bg-white",
    className,
  );
  if (!logoUrl || failed) {
    // The same name always gets the same colour.
    let sum = 0;
    for (const ch of name) sum += ch.codePointAt(0) ?? 0;
    return (
      <span className={cn(base, "display text-lg", TILES[sum % TILES.length])} aria-hidden>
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
