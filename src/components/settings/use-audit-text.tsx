"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFormat } from "@/i18n/use-format";
import { actionKey } from "@/lib/audit";
import { planName } from "@/lib/plans";
import type { AppRouter } from "@/server/trpc/router";
import type { Plan } from "@/types";
import type { inferRouterOutputs } from "@trpc/server";

export type AuditEntry = inferRouterOutputs<AppRouter>["audit"]["list"]["entries"][number];

const PLANS = new Set<string>(["FREE", "SOLO", "STARTER", "PRO", "ULTRA"]);

/** One entry as words: who did it, and what they did, in the reader's language. */
export function useAuditText() {
  const t = useTranslations("audit");
  const tr = useTranslations("role");
  const tp = useTranslations("plans");
  const f = useFormat();

  const role = (r?: string) => (r && tr.has(r) ? tr(r) : (r ?? "—"));
  const plan = (p?: string) => (!p || !PLANS.has(p) ? (p ?? "—") : p === "FREE" ? tp("noPlan") : planName(p as Plan));
  const money = (v: string | undefined, currency = "EUR") => (v !== undefined && Number.isFinite(Number(v)) ? f.money(Number(v), currency, { cents: true }) : "—");

  function params(e: AuditEntry): Record<string, string | number> {
    const v = e.values;
    const p: Record<string, string | number> = {
      name: e.name ?? t("unknownItem"),
      count: v.count ?? 0,
      amount: v.amount !== undefined ? f.money(v.amount, v.currency ?? "EUR", { cents: true }) : "—",
      role: role(v.role),
      from: v.from ?? "—",
      to: v.to ?? "—",
      date: "—",
    };
    switch (e.action) {
      case "subscription.price_changed":
        return { ...p, from: money(v.from, v.currency), to: money(v.to, v.currency) };
      case "subscription.renewed":
        return { ...p, date: f.day(v.to, true) };
      case "member.role_changed":
        return { ...p, from: role(v.from), to: role(v.to) };
      case "billing.plan_changed":
        return { ...p, from: plan(v.from), to: plan(v.to) };
      default:
        return p;
    }
  }

  const key = (e: AuditEntry) => `act.${actionKey(e.action)}`;

  return {
    who: (e: AuditEntry) => (e.actor === null ? t("system") : e.actorId || e.viaApi ? e.actor : t("left", { name: e.actor })),

    /** For the page: the thing it was about links to its page while it exists. */
    rich: (e: AuditEntry) =>
      t.has(key(e))
        ? t.rich(key(e), {
            ...params(e),
            e: (chunks) =>
              e.href ? (
                <Link href={e.href} className="font-medium text-foreground underline-offset-2 hover:underline">
                  {chunks}
                </Link>
              ) : (
                <span className="font-medium text-foreground">{chunks}</span>
              ),
          })
        : t("unknownAction", { action: e.action }),

    /** For the CSV file: the same sentence as plain text. */
    plain: (e: AuditEntry) => (t.has(key(e)) ? t.markup(key(e), { ...params(e), e: (chunks) => chunks }) : t("unknownAction", { action: e.action })),
  };
}
