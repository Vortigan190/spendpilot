"use client";

import { useTranslations } from "next-intl";
import { Check, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFormat } from "@/i18n/use-format";
import type { ShownStatus } from "@/server/expenses/rules";
import type { ExpenseDTO } from "@/server/trpc/routers/expense";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<ShownStatus, string> = {
  PLANNED: "bg-muted text-muted-foreground",
  INVOICED: "bg-accent text-accent-foreground",
  PARTIALLY_PAID: "bg-warning/15 text-amber-800 dark:text-warning",
  PAID: "bg-success/15 text-emerald-800 dark:text-success",
  CANCELLED: "bg-muted text-muted-foreground line-through",
  OVERDUE: "bg-danger/15 text-danger",
};

export function ExpenseStatusBadge({ status }: { status: ShownStatus }) {
  const t = useTranslations("expenseStatus");
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STATUS_TONE[status])}>
      {t(status)}
    </span>
  );
}

interface Props {
  items: ExpenseDTO[];
  canEdit: boolean;
  /** Editors change only the expenses they added. */
  canEditRow: (e: ExpenseDTO) => boolean;
  canDelete: boolean;
  onEdit: (e: ExpenseDTO) => void;
  onMarkPaid: (e: ExpenseDTO) => void;
  onDelete: (e: ExpenseDTO) => void;
}

const OPEN = new Set(["PLANNED", "INVOICED", "PARTIALLY_PAID"]);

export function ExpenseTable({ items, canEdit, canEditRow, canDelete, onEdit, onMarkPaid, onDelete }: Props) {
  const t = useTranslations("expenses");
  const tcat = useTranslations("expenseCategory");
  const f = useFormat();

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">
              {t("colDate")}
            </th>
            <th scope="col" className="px-4 py-2.5 font-medium">
              {t("colExpense")}
            </th>
            <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">
              {t("colCategory")}
            </th>
            <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">
              {t("colStatus")}
            </th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">
              {t("colAmount")}
            </th>
            {canEdit && (
              <th scope="col" className="w-10 px-2">
                <span className="sr-only">{t("edit")}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y">
          {items.map((e) => {
            const open = OPEN.has(e.status);
            const mine = canEditRow(e);
            return (
              <tr key={e.id} className="align-top">
                <td className="num hidden px-4 py-3 whitespace-nowrap text-muted-foreground sm:table-cell">
                  {f.day(e.expenseDate)}
                </td>
                <td className="w-full max-w-0 px-4 py-3 break-words">
                  {mine ? (
                    <button
                      type="button"
                      onClick={() => onEdit(e)}
                      className="text-left font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      {e.description}
                    </button>
                  ) : (
                    <p className="font-medium">{e.description}</p>
                  )}
                  {(() => {
                    const meta = [
                      e.supplierName,
                      e.departmentName,
                      open && e.dueDate ? t("due", { date: f.day(e.dueDate) }) : null,
                      e.status === "PAID" && e.paidAt ? t("paidOn", { date: f.day(e.paidAt) }) : null,
                    ].filter(Boolean);
                    return meta.length ? <p className="mt-0.5 text-xs text-muted-foreground">{meta.join(" · ")}</p> : null;
                  })()}
                  {/* Narrow screens: the date and category columns are hidden, so say them here. */}
                  <p className="mt-0.5 text-xs text-muted-foreground md:hidden">
                    <span className="num sm:hidden">{f.day(e.expenseDate)} · </span>
                    {tcat(e.category)}
                  </p>
                  <div className="mt-1.5 sm:hidden">
                    <ExpenseStatusBadge status={e.shownStatus} />
                  </div>
                </td>
                <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{tcat(e.category)}</td>
                <td className="hidden px-4 py-3 sm:table-cell">
                  <ExpenseStatusBadge status={e.shownStatus} />
                </td>
                <td
                  className={cn(
                    "num px-4 py-3 text-right font-medium whitespace-nowrap",
                    e.status === "CANCELLED" && "text-muted-foreground line-through",
                  )}
                >
                  {f.money(e.amount, e.currency, { cents: true })}
                </td>
                {canEdit && !mine && !canDelete && <td />}
                {canEdit && (mine || canDelete) && (
                  <td className="px-2 py-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button variant="ghost" size="icon" aria-label={t("editOne", { name: e.description })} />}
                      >
                        <MoreHorizontal />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {mine && open && (
                          <DropdownMenuItem onClick={() => onMarkPaid(e)}>
                            <Check /> {t("markPaid")}
                          </DropdownMenuItem>
                        )}
                        {mine && (
                          <DropdownMenuItem onClick={() => onEdit(e)}>
                            <Pencil /> {t("edit")}
                          </DropdownMenuItem>
                        )}
                        {canDelete && (
                          <DropdownMenuItem variant="destructive" onClick={() => onDelete(e)}>
                            <Trash2 /> {t("delete")}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
