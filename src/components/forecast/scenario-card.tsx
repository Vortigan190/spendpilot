"use client";

// "What if I cancel these?": tick subscriptions and see what stays in the
// till over the chosen horizon. An estimate on monthlised costs, kept next to
// the forecast so the question is answered where it comes up.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Scissors } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";
import { cn } from "@/lib/utils";

const KEEP = new Set(["ACTIVE", "TRIAL", "PAST_DUE"]);

export function ScenarioCard({ horizon }: { horizon: number }) {
  const trpc = useTRPC();
  const t = useTranslations("forecast");
  const f = useFormat();
  const list = useQuery(trpc.subscription.list.queryOptions({}));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");

  const subs = useMemo(
    () => (list.data ?? []).filter((s) => KEEP.has(s.status) && s.monthlyCost > 0).sort((a, b) => b.monthlyCost - a.monthlyCost),
    [list.data],
  );
  const shown = q.trim() ? subs.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase())) : subs;
  const chosen = subs.filter((s) => picked.has(s.id));

  // One sum per currency: amounts in different currencies are never added together.
  const totals = new Map<string, number>();
  for (const s of chosen) totals.set(s.currency, (totals.get(s.currency) ?? 0) + s.monthlyCost);
  const amounts = (months: number) =>
    [...totals.entries()].map(([currency, monthly]) => f.money(monthly * months, currency)).join(" + ");

  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!subs.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Scissors className="size-4" aria-hidden /> {t("scenarioTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">{t("scenarioIntro")}</p>
        {subs.length > 8 && (
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("scenarioSearch")} aria-label={t("scenarioSearch")} />
        )}
        <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {shown.map((s) => (
            <li key={s.id}>
              <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-accent", picked.has(s.id) && "bg-accent")}>
                <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} className="size-4 accent-primary" />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="num text-muted-foreground">{t("scenarioPerMonth", { amount: f.money(s.monthlyCost, s.currency) })}</span>
              </label>
            </li>
          ))}
        </ul>
        <div aria-live="polite" className={cn("rounded-2xl border px-4 py-3", chosen.length && "border-line bg-accent")}>
          {chosen.length === 0 ? (
            <p className="text-muted-foreground">{t("scenarioEmpty")}</p>
          ) : (
            <>
              <p className="font-medium">
                {t.rich("scenarioResult", {
                  count: chosen.length,
                  months: horizon,
                  amount: () => <span className="num font-semibold">{amounts(horizon)}</span>,
                })}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t.rich("scenarioYearly", { amount: () => <span className="num">{amounts(12)}</span> })} · {t("scenarioNote")}
              </p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
