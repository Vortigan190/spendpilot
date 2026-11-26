"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTRPC } from "@/trpc/client";
import { InvoiceList } from "./invoice-list";
import { InvoiceUpload } from "./invoice-upload";

/** The subscription page's invoices card: its invoices, plus upload on Pro. */
export function SubscriptionInvoices({ subscriptionId, canEdit }: { subscriptionId: string; canEdit: boolean }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const status = useQuery(trpc.invoice.status.queryOptions());
  const list = useQuery(trpc.invoice.list.queryOptions({ subscriptionId }));
  const refresh = () => queryClient.invalidateQueries(trpc.invoice.pathFilter());
  const invoices = list.data ?? [];
  const canUpload = !!status.data?.canUpload && !!status.data.storage && canEdit;

  if (!list.data || (!invoices.length && !canUpload && !status.data?.canUpload)) {
    // Not on Pro and nothing stored: a one-line pointer instead of an empty card.
    return list.data && status.data ? (
      <p className="text-sm text-muted-foreground">
        Keep this subscription&apos;s invoices here on the Pro plan.{" "}
        <Link href="/settings/billing" className="font-medium text-primary underline-offset-4 hover:underline">
          See Pro
        </Link>
      </p>
    ) : null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invoices</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {invoices.length > 0 && <InvoiceList invoices={invoices} canEdit={canEdit} subscriptionId={subscriptionId} />}
        {canUpload && <InvoiceUpload compact subscriptionId={subscriptionId} onUploaded={refresh} />}
        {!invoices.length && !canUpload && <p className="text-sm text-muted-foreground">No invoices yet.</p>}
      </CardContent>
    </Card>
  );
}
