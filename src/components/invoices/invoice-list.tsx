"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useTranslations } from "next-intl";
import { Download, FileText, ImageIcon, PanelRightOpen, Trash2 } from "lucide-react";
import { DetailSheet } from "@/components/detail/detail-sheet";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useFormat } from "@/i18n/use-format";
import type { AppRouter } from "@/server/trpc/router";
import { useTRPC } from "@/trpc/client";

type Invoice = inferRouterOutputs<AppRouter>["invoice"]["list"][number];

const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const dayValue = (d: Date | string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");

/**
 * Invoices with their subscription, date and amount, editable in place by
 * editors. `subscriptionId` narrows it to one subscription (its own page).
 */
export function InvoiceList({ invoices, canEdit, subscriptionId }: { invoices: Invoice[]; canEdit: boolean; subscriptionId?: string }) {
  const trpc = useTRPC();
  const t = useTranslations("invoices");
  const f = useFormat();
  const queryClient = useQueryClient();
  const subs = useQuery({ ...trpc.subscription.list.queryOptions(), enabled: !subscriptionId && canEdit });
  const [confirming, setConfirming] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries(trpc.invoice.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);
  const update = useMutation(trpc.invoice.update.mutationOptions({ onSuccess: refresh, onError }));
  const remove = useMutation(
    trpc.invoice.delete.mutationOptions({
      onSuccess: () => {
        toast.success(t("deleted"));
        setConfirming(null);
        refresh();
      },
      onError,
    }),
  );

  const viewed = invoices.find((i) => i.id === viewing) ?? null;

  return (
    <>
    <InvoiceDetail invoice={viewed} onClose={() => setViewing(null)} />
    <ul className="divide-y-2 panel">
      {invoices.map((inv) => {
        const Icon = inv.mimeType === "application/pdf" ? FileText : ImageIcon;
        const href = `/api/invoices/${inv.id}/file`;
        return (
          <li key={inv.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl border-2 border-line bg-sun text-ink">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <a href={href} target="_blank" rel="noopener" className="block truncate text-sm font-medium hover:underline">
                  {inv.fileName}
                </a>
                <p className="text-xs text-muted-foreground">
                  {t("uploadedOn", { size: kb(inv.fileSize), date: f.day(inv.createdAt, true) })}
                  {inv.vendor && <> · {t("readAs", { vendor: inv.vendor })}</>}
                </p>
              </div>
            </div>

            {canEdit ? (
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                {!subscriptionId && (
                  <NativeSelect
                    aria-label={t("subscriptionFor", { name: inv.fileName })}
                    className="col-span-2 sm:w-48"
                    value={inv.subscription?.id ?? ""}
                    onChange={(e) => update.mutate({ id: inv.id, subscriptionId: e.target.value || null })}
                  >
                    <option value="">{t("notLinked")}</option>
                    {inv.subscription && !subs.data?.some((s) => s.id === inv.subscription?.id) && (
                      <option value={inv.subscription.id}>{inv.subscription.name}</option>
                    )}
                    {subs.data?.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </NativeSelect>
                )}
                <Input
                  type="date"
                  aria-label={t("dateFor", { name: inv.fileName })}
                  className="h-8 sm:w-36"
                  defaultValue={dayValue(inv.invoiceDate)}
                  onBlur={(e) => {
                    if (e.target.value !== dayValue(inv.invoiceDate)) {
                      update.mutate({ id: inv.id, invoiceDate: e.target.value ? new Date(`${e.target.value}T12:00:00Z`) : null });
                    }
                  }}
                />
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder={t("amountPlaceholder")}
                  aria-label={t("amountFor", { name: inv.fileName })}
                  className="num h-8 sm:w-28"
                  defaultValue={inv.amount ?? ""}
                  onBlur={(e) => {
                    const v = e.target.value === "" ? null : Number(e.target.value);
                    if (v !== inv.amount && (v === null || Number.isFinite(v))) update.mutate({ id: inv.id, amount: v });
                  }}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground lg:w-72 lg:text-right">
                {inv.subscription?.name ?? t("notLinked")} ·{" "}
                {inv.invoiceDate ? f.day(inv.invoiceDate, true) : t("noDate")}
                {inv.amount !== null && <> · {f.money(inv.amount, inv.currency ?? "EUR", { cents: true })}</>}
              </p>
            )}

            <div className="flex items-center gap-1 self-end lg:self-auto">
              <Button size="icon" variant="ghost" aria-label={t("openOne", { name: inv.fileName })} onClick={() => setViewing(inv.id)}>
                <PanelRightOpen className="size-4" />
              </Button>
              <a
                href={`${href}?download`}
                className="flex size-8 items-center justify-center rounded-lg hover:bg-muted"
                aria-label={t("download", { name: inv.fileName })}
              >
                <Download className="size-4" />
              </a>
              {canEdit &&
                (confirming === inv.id ? (
                  <Button size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate({ id: inv.id })}>
                    {t("deleteForGood")}
                  </Button>
                ) : (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t("deleteOne", { name: inv.fileName })}
                    onClick={() => setConfirming(inv.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                ))}
            </div>
          </li>
        );
      })}
    </ul>
    </>
  );
}

/** An invoice in the side panel: the document itself next to what was read from it. */
function InvoiceDetail({ invoice: inv, onClose }: { invoice: Invoice | null; onClose: () => void }) {
  const t = useTranslations("invoices");
  const td = useTranslations("detailSheet");
  const f = useFormat();
  const href = inv ? `/api/invoices/${inv.id}/file` : "";

  return (
    <DetailSheet
      open={!!inv}
      onOpenChange={(open) => !open && onClose()}
      eyebrow={td("invoice")}
      title={inv?.fileName ?? ""}
      amount={inv?.amount != null ? f.money(inv.amount, inv.currency ?? "EUR", { cents: true }) : undefined}
      facts={
        inv
          ? [
              { label: td("invoiceDate"), value: inv.invoiceDate ? <span className="num">{f.day(inv.invoiceDate, true)}</span> : t("noDate") },
              { label: td("subscription"), value: inv.subscription?.name ?? t("notLinked") },
              { label: td("readVendor"), value: inv.vendor ?? "—" },
              { label: td("uploaded"), value: t("uploadedOn", { size: kb(inv.fileSize), date: f.day(inv.createdAt, true) }) },
            ]
          : []
      }
      body={
        inv && (
          <div className="overflow-hidden rounded-lg border-2 bg-muted/40">
            {inv.mimeType === "application/pdf" ? (
              <iframe src={href} title={inv.fileName} className="h-[28rem] w-full bg-white" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- served by our own route, after the access check
              <img src={href} alt={inv.fileName} className="max-h-[28rem] w-full object-contain" />
            )}
            <div className="flex justify-end border-t-2 bg-card px-3 py-2">
              <a href={`${href}?download`} className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:underline">
                <Download className="size-4" /> {td("download")}
              </a>
            </div>
          </div>
        )
      }
      entity={inv ? { type: "invoice", id: inv.id } : null}
    />
  );
}
