"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, CircleAlert, ClipboardCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/i18n/use-format";
import type { AssistantProposal } from "@/lib/assistant-actions";
import type { ExpenseCategory } from "@/server/expenses/rules";
import { useTRPC } from "@/trpc/client";

type State = { step: "pending" } | { step: "working" } | { step: "done"; count: number } | { step: "dismissed" } | { step: "failed"; message: string };

const SHOWN = 6;

/**
 * A change the assistant prepared. Nothing has happened yet: Confirm runs it
 * through the app's own actions, with this person's permissions; Cancel drops it.
 */
export function ProposalCard({ proposal: p }: { proposal: AssistantProposal }) {
  const trpc = useTRPC();
  const t = useTranslations("assistantActions");
  const tcat = useTranslations("expenseCategory");
  const tstatus = useTranslations("expenseStatus");
  const f = useFormat();
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ step: "pending" });

  const bulk = useMutation(trpc.subscription.bulk.mutationOptions());
  const markPaid = useMutation(trpc.expense.markPaid.mutationOptions());
  const addExpense = useMutation(trpc.expense.create.mutationOptions());

  async function confirm() {
    setState({ step: "working" });
    try {
      let count = 0;
      if (p.kind === "markReviewed") count = (await bulk.mutateAsync({ ids: p.ids, action: { type: "markReviewed" } })).count;
      else if (p.kind === "assignOwner") count = (await bulk.mutateAsync({ ids: p.ids, action: { type: "assignOwner", ownerId: p.ownerId } })).count;
      else if (p.kind === "markPaid") {
        // One by one: each expense is checked against what this person may change.
        let refused = "";
        for (const item of p.items) {
          try {
            await markPaid.mutateAsync({ id: item.id });
            count += 1;
          } catch (e) {
            refused = e instanceof Error ? e.message : "";
          }
        }
        if (count === 0) throw new Error(refused || t("failed"));
      } else {
        const e = p.expense;
        await addExpense.mutateAsync({
          description: e.description,
          supplierName: e.supplierName,
          departmentId: null,
          projectId: null,
          category: e.category as ExpenseCategory,
          type: "ONE_TIME",
          amount: e.amount,
          vatAmount: null,
          currency: e.currency,
          expenseDate: e.expenseDate,
          dueDate: null,
          paidAt: null,
          status: e.status,
          paymentMethod: null,
          invoiceNumber: null,
          employeeName: null,
          notes: null,
        });
        count = 1;
      }
      setState({ step: "done", count });
      queryClient.invalidateQueries();
    } catch (e) {
      setState({ step: "failed", message: e instanceof Error && e.message ? e.message : t("failed") });
    }
  }

  const title =
    p.kind === "markReviewed"
      ? t("markReviewed", { count: p.ids.length })
      : p.kind === "assignOwner"
        ? t("assignOwner", { count: p.ids.length, name: p.ownerName })
        : p.kind === "markPaid"
          ? t("markPaid", { count: p.items.length })
          : t("addExpense");

  const lines: string[] =
    p.kind === "markPaid"
      ? p.items.map((i) => `${i.description} · ${f.day(i.date)} · ${f.money(i.amount, i.currency, { cents: true })}`)
      : p.kind === "addExpense"
        ? [
            `${p.expense.description} · ${f.money(p.expense.amount, p.expense.currency, { cents: true })}`,
            [f.day(p.expense.expenseDate, true), p.expense.supplierName, tcat(p.expense.category), p.expense.status === "PAID" ? tstatus("PAID") : t("toPay")].filter(Boolean).join(" · "),
          ]
        : p.names;

  return (
    <section aria-label={t("aria")} className="mt-3 rounded-2xl border-2 border-line bg-butter text-ink p-3 text-sm">
      <p className="eyebrow flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <ClipboardCheck className="size-3.5" aria-hidden /> {t("eyebrow")}
      </p>
      <p className="mt-1 font-medium">{title}</p>
      <ul className="mt-1.5 space-y-0.5 text-muted-foreground">
        {lines.slice(0, SHOWN).map((line, i) => (
          <li key={i} className="[overflow-wrap:anywhere]">
            {line}
          </li>
        ))}
        {lines.length > SHOWN && <li>{t("more", { count: lines.length - SHOWN })}</li>}
      </ul>

      {state.step === "done" ? (
        <p className="mt-3 flex items-center gap-1.5 font-medium text-success">
          <Check className="size-4" aria-hidden /> {t("done", { count: state.count })}
        </p>
      ) : state.step === "dismissed" ? (
        <p className="mt-3 text-muted-foreground">{t("dismissed")}</p>
      ) : (
        <>
          {state.step === "failed" && (
            <p role="alert" className="mt-3 flex items-start gap-1.5 text-danger">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.message}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={state.step === "working"} onClick={confirm}>
              <Check /> {state.step === "working" ? t("working") : t("confirm")}
            </Button>
            <Button size="sm" variant="ghost" disabled={state.step === "working"} onClick={() => setState({ step: "dismissed" })}>
              <X /> {t("cancel")}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("note")}</p>
        </>
      )}
    </section>
  );
}
