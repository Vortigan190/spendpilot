"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Download, History, Lock } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { AUDIT_AREAS, EXPORT_MAX, toCsv, type AuditArea } from "@/lib/audit";
import { PLAN_LIMITS } from "@/lib/plans";
import { useTRPC } from "@/trpc/client";
import { useAuditText, type AuditEntry } from "./use-audit-text";

/** "2026-11-27" for the day an instant falls on, where the reader is. */
function localDay(at: Date | string) {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Today or yesterday, which read better as words. */
function recent(at: Date) {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return localDay(at) === localDay(new Date()) || localDay(at) === localDay(yesterday);
}

function download(name: string, text: string) {
  // The BOM makes Excel read the accents right.
  const url = URL.createObjectURL(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AuditView() {
  const trpc = useTRPC();
  const t = useTranslations("audit");
  const f = useFormat();
  const text = useAuditText();
  const queryClient = useQueryClient();
  const { org, plan, isAdmin, members, can } = useOrganization();
  const allowed = isAdmin && can("auditLog");
  const [actor, setActor] = useState("");
  const [area, setArea] = useState<AuditArea | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [exporting, setExporting] = useState(false);

  // Days are the reader's days: midnight to midnight where they are.
  const filters = useMemo(
    () => ({
      ...(actor && { actor }),
      ...(area && { area }),
      ...(from && { from: new Date(`${from}T00:00:00`) }),
      ...(to && { to: new Date(`${to}T23:59:59.999`) }),
    }),
    [actor, area, from, to],
  );
  const filtered = Object.keys(filters).length > 0;

  const list = useInfiniteQuery(
    trpc.audit.list.infiniteQueryOptions(filters, { enabled: allowed, getNextPageParam: (last) => last.nextCursor }),
  );
  const entries = useMemo(() => list.data?.pages.flatMap((p) => p.entries) ?? [], [list.data]);
  const days = useMemo(() => {
    const groups: { day: string; at: Date; entries: AuditEntry[] }[] = [];
    for (const e of entries) {
      const day = localDay(e.at);
      const last = groups[groups.length - 1];
      if (last?.day === day) last.entries.push(e);
      else groups.push({ day, at: new Date(e.at), entries: [e] });
    }
    return groups;
  }, [entries]);

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await queryClient.fetchQuery({ ...trpc.audit.export.queryOptions(filters), staleTime: 0 });
      if (!res.entries.length) return void toast.info(t("exportEmpty"));
      const rows = [
        [t("csvDate"), t("csvTime"), t("csvPerson"), t("csvAction"), t("csvArea"), t("csvCode"), t("csvItem")],
        ...res.entries.map((e) => [
          localDay(e.at),
          f.time(e.at),
          text.who(e),
          text.plain(e),
          e.area ? t(`area_${e.area}`) : "",
          e.action,
          `${e.entityType}:${e.entityId}`,
        ]),
      ];
      // Excel set to Italian splits columns on ";", in English on ",".
      download(`spendpilot-audit-${localDay(new Date())}.csv`, toCsv(rows, f.locale === "it" ? ";" : ","));
      if (res.truncated) toast.warning(t("exportTruncated", { count: EXPORT_MAX }));
      else toast.success(t("exported", { count: res.entries.length }));
    } catch {
      toast.error(t("exportFailed"));
    } finally {
      setExporting(false);
    }
  }

  function clear() {
    setActor("");
    setArea("");
    setFrom("");
    setTo("");
  }

  const header = (
    <div>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("intro")}</p>
    </div>
  );

  if (!org) return <Skeleton className="h-64 w-full max-w-3xl rounded-xl" />;
  if (!isAdmin) {
    return (
      <div className="max-w-3xl space-y-6">
        {header}
        <p className="flex items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" /> {t("adminOnly")}
        </p>
      </div>
    );
  }
  if (!allowed) {
    return (
      <div className="max-w-3xl space-y-6">
        {header}
        <UpgradePrompt feature="auditLog" pitch={t("pitch")} />
      </div>
    );
  }
  const reach = plan ? PLAN_LIMITS[plan].auditLogDays : 0;

  return (
    <div className="max-w-3xl space-y-6">
      {header}
      {reach > 0 && <p className="-mt-3 text-xs text-muted-foreground">{t(plan === "STARTER" ? "planDaysUpgrade" : "planDays", { days: reach })}</p>}

      <div className="flex flex-wrap items-end gap-2">
        <NativeSelect aria-label={t("filterPerson")} value={actor} onChange={(e) => setActor(e.target.value)} className="w-auto max-w-full">
          <option value="">{t("allPeople")}</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name ?? m.email}
            </option>
          ))}
          <option value="system">{t("systemOption")}</option>
        </NativeSelect>
        <NativeSelect aria-label={t("filterArea")} value={area} onChange={(e) => setArea(e.target.value as AuditArea | "")} className="w-auto max-w-full">
          <option value="">{t("allAreas")}</option>
          {AUDIT_AREAS.map((a) => (
            <option key={a} value={a}>
              {t(`area_${a}`)}
            </option>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {t("from")}
          <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-8 w-auto" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {t("to")}
          <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-8 w-auto" />
        </label>
        {filtered && (
          <Button variant="ghost" size="sm" onClick={clear}>
            {t("clear")}
          </Button>
        )}
        <Button variant="outline" size="sm" className="ml-auto" disabled={exporting || entries.length === 0} onClick={exportCsv}>
          <Download /> {t("export")}
        </Button>
      </div>

      {list.isPending ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : list.isError ? (
        <p className="text-sm text-danger">{t("loadError")}</p>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <History className="size-5" />
          </span>
          {filtered ? (
            <>
              <p className="mt-4 text-sm text-muted-foreground">{t("emptyFiltered")}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={clear}>
                {t("clear")}
              </Button>
            </>
          ) : (
            <>
              <h2 className="mt-4 font-semibold">{t("empty")}</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {days.map((d) => (
            <section key={d.day} aria-labelledby={`day-${d.day}`}>
              <h2 id={`day-${d.day}`} className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {recent(d.at) ? `${f.relativeDays(d.at)} · ${f.day(d.at, true)}` : f.day(d.at, true)}
              </h2>
              <ol className="divide-y panel">
                {d.entries.map((e) => (
                  <li key={e.id} className="flex gap-3 px-4 py-3">
                    <time dateTime={new Date(e.at).toISOString()} className="num w-14 shrink-0 pt-0.5 text-xs text-muted-foreground">
                      {f.time(e.at)}
                    </time>
                    <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                      <p>
                        <span className="font-medium">{text.who(e)}</span> <span className="text-muted-foreground">{text.rich(e)}</span>
                      </p>
                      {e.area && (
                        <span className="mt-1 inline-block rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{t(`area_${e.area}`)}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {list.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                {t("loadMore")}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
