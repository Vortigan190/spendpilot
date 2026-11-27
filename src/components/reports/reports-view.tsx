"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Download, FileText, FolderArchive, Mail, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";

/** The file name the server chose, from Content-Disposition. */
function fileNameOf(res: Response, fallback: string) {
  return /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallback;
}

export function ReportsView() {
  const trpc = useTRPC();
  const t = useTranslations("report");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { org, can, canManage } = useOrganization();
  const allowed = !!org && can("reports");
  const list = useQuery(trpc.report.list.queryOptions(undefined, { enabled: allowed }));
  const [busy, setBusy] = useState<string | null>(null);
  const refreshList = () => queryClient.invalidateQueries(trpc.report.pathFilter());
  const refresh = useMutation(
    trpc.report.refresh.mutationOptions({
      onSuccess: () => (toast.success(t("refreshed")), refreshList()),
      onError: (e) => toast.error(e.message),
    }),
  );
  const monthName = (key: string) => new Intl.DateTimeFormat(f.locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-15T12:00:00Z`));

  // Fetched rather than linked, so the list can show it was made once it's done.
  async function download(period: string, kind: "pdf" | "zip" = "pdf") {
    setBusy(kind === "zip" ? `zip:${period}` : period);
    try {
      const res = await fetch(kind === "zip" ? `/api/accountant/${period}` : `/api/reports/${period}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        return void toast.error(body?.error ?? t("loadError"));
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = fileNameOf(res, `spendpilot-${period}.${kind}`);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      refreshList();
    } catch {
      toast.error(t("loadError"));
    } finally {
      setBusy(null);
    }
  }

  const header = (
    <div className="max-w-2xl">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
    </div>
  );

  if (!org) return <Skeleton className="h-64 w-full max-w-3xl rounded-xl" />;
  if (!allowed) {
    return (
      <div className="max-w-3xl space-y-6">
        {header}
        <UpgradePrompt feature="reports" pitch={t("pitch")} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      {header}
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Mail className="mt-0.5 size-4 shrink-0" /> {t("emailNote")}
      </p>

      {list.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : !list.data ? (
        <p className="text-sm text-danger">{t("loadError")}</p>
      ) : list.data.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <FileText className="size-5" />
          </span>
          <h2 className="mt-4 font-semibold">{t("empty")}</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("emptyBody")}</p>
        </div>
      ) : (
        <ul className="divide-y panel">
          {list.data.map((r) => (
            <li key={r.period} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <FileText className="size-4" />
              </span>
              {/* At least 10rem for the month: on a phone the buttons go to the next line instead. */}
              <div className="min-w-40 flex-1">
                <p className="font-medium capitalize">{monthName(r.period)}</p>
                <p className="text-xs text-muted-foreground">
                  {r.made
                    ? `${t("rowTotal", { total: f.money(r.made.total, r.made.currency) })} · ${t("made", { date: f.day(r.made.generatedAt, true) })}`
                    : t("notMade")}
                </p>
              </div>
              <div className="ml-auto flex gap-2">
                {canManage && r.made && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={refresh.isPending}
                    onClick={() => refresh.mutate({ period: r.period })}
                    aria-label={`${t("refresh")} · ${monthName(r.period)}`}
                  >
                    <RefreshCw className={refresh.isPending && refresh.variables?.period === r.period ? "animate-spin" : undefined} />
                    <span className="hidden sm:inline">{t("refresh")}</span>
                  </Button>
                )}
                <Button variant="outline" size="sm" disabled={busy === r.period} onClick={() => download(r.period)}>
                  <Download /> {t("download")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy === `zip:${r.period}`}
                  onClick={() => download(r.period, "zip")}
                  aria-label={`${t("accountantZip")} · ${monthName(r.period)}`}
                >
                  <FolderArchive /> <span className="hidden sm:inline">{t("accountantZip")}</span>
                  <span className="sm:hidden">ZIP</span>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
