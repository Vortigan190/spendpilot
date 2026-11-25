"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

const STEPS = [
  "Reading receipts and payment emails…",
  "Picking out the subscriptions…",
  "Checking what you already track…",
];

/** Shown while a scan runs. The server does the work in one request, so the steps are indicative. */
export function ScanProgress() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1600);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" aria-live="polite" className="rounded-xl border bg-card p-5">
      <div className="flex items-center gap-3 text-sm font-medium">
        <Loader2 className="size-4 animate-spin text-primary" />
        {STEPS[step]}
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full w-1/3 animate-[scan-bar_1.4s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none" />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Only receipts are read. No email content is stored.</p>
    </div>
  );
}
