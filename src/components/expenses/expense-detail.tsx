"use client";

import { useTranslations } from "next-intl";
import { Check, Pencil } from "lucide-react";
import { DetailSheet, type DetailFact } from "@/components/detail/detail-sheet";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/i18n/use-format";
import type { ExpenseDTO } from "@/server/trpc/routers/expense";
import { ExpenseStatusBadge } from "./expense-table";

const OPEN = new Set(["PLANNED", "INVOICED", "PARTIALLY_PAID"]);

/** An expense in the side panel: every field, and what happened to it. */
export function ExpenseDetail({
  expense,
  canEdit,
  busy,
  onClose,
  onEdit,
  onMarkPaid,
}: {
  expense: ExpenseDTO | null;
  canEdit: boolean;
  busy: boolean;
  onClose: () => void;
  onEdit: (e: ExpenseDTO) => void;
  onMarkPaid: (e: ExpenseDTO) => void;
}) {
  const t = useTranslations("expenses");
  const td = useTranslations("detailSheet");
  const tcat = useTranslations("expenseCategory");
  const ttype = useTranslations("expenseType");
  const tpay = useTranslations("paymentMethod");
  const f = useFormat();
  const e = expense;

  const facts: DetailFact[] = e
    ? [
        { label: t("fDate"), value: <span className="num">{f.day(e.expenseDate, true)}</span> },
        { label: t("fSupplier"), value: e.supplierName ?? "—" },
        { label: t("fDepartment"), value: e.departmentName ?? "—" },
        ...(e.projectName ? [{ label: t("fProject"), value: e.projectName }] : []),
        { label: t("fCategory"), value: tcat(e.category) },
        { label: t("fType"), value: ttype(e.type) },
        ...(e.vatAmount !== null ? [{ label: t("fVat"), value: <span className="num">{f.money(e.vatAmount, e.currency, { cents: true })}</span> }] : []),
        ...(e.dueDate ? [{ label: t("fDue"), value: <span className="num">{f.day(e.dueDate, true)}</span> }] : []),
        ...(e.paidAt ? [{ label: t("fPaidAt"), value: <span className="num">{f.day(e.paidAt, true)}</span> }] : []),
        { label: t("fMethod"), value: e.paymentMethod ? tpay(e.paymentMethod) : "—" },
        { label: t("fInvoice"), value: e.invoiceNumber ?? "—" },
        ...(e.employeeName ? [{ label: t("fEmployee"), value: e.employeeName }] : []),
        { label: td("addedBy"), value: e.createdBy ?? "—" },
      ]
    : [];

  return (
    <DetailSheet
      open={!!e}
      onOpenChange={(open) => !open && onClose()}
      eyebrow={td("expense")}
      title={e?.description ?? ""}
      amount={e ? f.money(e.amount, e.currency, { cents: true }) : undefined}
      status={e ? <ExpenseStatusBadge status={e.shownStatus} /> : undefined}
      facts={facts}
      body={e?.notes ? <p className="rounded-lg border-2 bg-muted/40 p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">{e.notes}</p> : undefined}
      actions={
        e && canEdit ? (
          <>
            {OPEN.has(e.status) && (
              <Button size="sm" disabled={busy} onClick={() => onMarkPaid(e)}>
                <Check /> {t("markPaid")}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => onEdit(e)}>
              <Pencil /> {t("edit")}
            </Button>
          </>
        ) : undefined
      }
      entity={e ? { type: "expense", id: e.id } : null}
    />
  );
}
