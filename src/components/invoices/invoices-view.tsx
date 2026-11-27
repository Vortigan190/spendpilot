"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";
import { InvoiceList } from "./invoice-list";
import { InvoiceUpload } from "./invoice-upload";

export function InvoicesView() {
  const trpc = useTRPC();
  const t = useTranslations("invoices");
  const f = useFormat();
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
    const c = i.currency ?? "EUR";
    totals.set(c, (totals.get(c) ?? 0) + i.amount);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {status.isPending || list.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : (
        <>
          {status.data && !status.data.canUpload ? (
            <UpgradePrompt feature="invoiceStorage" compact={invoices.length > 0} pitch={t("lockedPitch")} />
          ) : status.data && !status.data.storage ? (
            <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
              {t("storageOff")}
            </p>
          ) : (
            canEdit && (
              <div className="space-y-2">
                <InvoiceUpload onUploaded={refresh} />
                {status.data?.reader && (
                  <p className="text-xs text-muted-foreground">{t("readerNote")}</p>
                )}
              </div>
            )
          )}

          {invoices.length > 0 ? (
            <section aria-labelledby="inv-h" className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="inv-h" className="text-sm font-semibold">
                  {t("count", { count: invoices.length })}
                  {unlinked > 0 && (
                    <span className="font-normal text-muted-foreground"> · {t("notLinkedCount", { count: unlinked })}</span>
                  )}
                </h2>
                {totals.size > 0 && (
                  <p className="num text-sm text-muted-foreground">
                    {t("yearTotal", {
                      year: thisYear,
                      total: [...totals].map(([c, v]) => f.money(v, c, { cents: true })).join(" + "),
                    })}
                  </p>
                )}
              </div>
              <InvoiceList invoices={invoices} canEdit={canEdit} />
            </section>
          ) : (
            status.data?.canUpload && (
              <p className="text-center text-sm text-muted-foreground">{t("empty")}</p>
            )
          )}
        </>
      )}
    </div>
  );
}
