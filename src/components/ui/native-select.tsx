import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Native <select>: accessible, works on every phone, matches Input styling. */
export function NativeSelect({
  className,
  children,
  quiet,
  ...props
}: React.ComponentProps<"select"> & {
  /** Inside a table row: lower, with a thinner outline, so a column of them stays calm. */
  quiet?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        className={cn(
          "w-full appearance-none rounded-md border-input bg-card py-1 font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 aria-invalid:border-destructive [&>option]:bg-popover [&>option]:font-normal [&>option]:text-popover-foreground",
          quiet ? "h-9 border pr-8 pl-3 text-sm" : "h-10 border pr-10 pl-4 text-[0.9375rem]",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-foreground", quiet ? "right-2.5" : "right-3.5")} />
    </div>
  );
}
