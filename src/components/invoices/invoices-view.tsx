"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { formatMoney } from "@/lib/formatters";
import { useTRPC } from "@/trpc/client";
import { InvoiceList } from "./invoice-list";
import { InvoiceUpload } from "./invoice-upload";

export function InvoicesView() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { canEdit } = useOrganization();
  const status = useQuery(trpc.invoice.status.queryOptions());
  const list = useQuery(trpc.invoice.list.queryOptions());
  const refresh = () => queryClient.invalidateQueries(trpc.invoice.pathFilter());

  const invoices = list.data ?? [];
  const unlinked = invoices.filter((i) => !i.subscription).length;
  const thisYear = new Date().getFullYear();
  // Totals per currency for invoices dated this year (never mix currencies).
  const totals = new Map<string, number>();
  for (const i of invoices) {
    if (i.amount === null || !i.invoiceDate || new Date(i.invoiceDate).getFullYear() !== thisYear) continue;
    const c = i.currency ?? "USD";
    totals.set(c, (totals.get(c) ?? 0) + i.amount);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Invoices</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every invoice in one place, linked to the subscription it pays for. Ready when finance asks.
        </p>
      </div>

      {status.isPending || list.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : (
        <>
          {status.data && !status.data.canUpload ? (
            <UpgradePrompt
              feature="invoiceStorage"
              compact={invoices.length > 0}
              pitch="Upload invoices as PDFs or photos, keep them next to each subscription, and find any of them in seconds at year end."
            />
          ) : status.data && !status.data.storage ? (
            <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
              File storage isn&apos;t connected on this server yet, so uploads are paused.
            </p>
          ) : (
            canEdit && (
              <div className="space-y-2">
                <InvoiceUpload onUploaded={refresh} />
                {status.data?.reader && (
                  <p className="text-xs text-muted-foreground">
                    Claude reads the vendor, date and total of each invoice and links it to its subscription when the match is
                    clear. Check anything it couldn&apos;t read below.
                  </p>
                )}
              </div>
            )
          )}

          {invoices.length > 0 ? (
            <section aria-labelledby="inv-h" className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="inv-h" className="text-sm font-semibold">
                  {invoices.length} invoice{invoices.length === 1 ? "" : "s"}
                  {unlinked > 0 && <span className="font-normal text-muted-foreground"> · {unlinked} not linked</span>}
                </h2>
                {totals.size > 0 && (
                  <p className="num text-sm text-muted-foreground">
                    {thisYear}:{" "}
                    {[...totals].map(([c, v]) => formatMoney(v, c, { cents: true })).join(" + ")}
                  </p>
                )}
              </div>
              <InvoiceList invoices={invoices} canEdit={canEdit} />
            </section>
          ) : (
            status.data?.canUpload && (
              <p className="text-center text-sm text-muted-foreground">No invoices yet. Upload the first one above.</p>
            )
          )}
        </>
      )}
    </div>
  );
}
