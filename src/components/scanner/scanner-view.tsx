"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, Mail, RefreshCw, ShieldCheck, Sparkles, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { relativeDays } from "@/lib/formatters";
import { hasFeature, planName } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { ScanProgress } from "./scan-progress";
import { StatementImport } from "./statement-import";
import { ScanResults } from "./scan-results";

/** Reasons a connection can fail, as sent back in ?error=. Their words are under "scanner" in the messages. */
const ERRORS = [
  "google_not_configured",
  "microsoft_not_configured",
  "access_denied",
  "state_mismatch",
  "forbidden",
  "missing_code",
  "google_exchange_failed",
  "microsoft_exchange_failed",
] as const;
const isKnownError = (e: string | undefined): e is (typeof ERRORS)[number] => !!e && (ERRORS as readonly string[]).includes(e);

export function ScannerView({ error }: { error?: string }) {
  const trpc = useTRPC();
  const t = useTranslations("scanner");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const { canEdit } = useOrganization();
  const status = useQuery(trpc.scanner.status.queryOptions());
  const refresh = () => {
    queryClient.invalidateQueries(trpc.scanner.status.pathFilter());
    queryClient.invalidateQueries(trpc.subscription.pathFilter());
  };

  const scan = useMutation(
    trpc.scanner.scan.mutationOptions({
      onSuccess: (s) => {
        const tracked = s.alreadyTracked.length;
        toast.success(
          t("scanDone", { scanned: s.scanned, imported: s.imported.length }) +
            (tracked ? t("scanDoneTracked", { count: tracked }) : ""),
        );
        const up = s.priceChanges.filter((p) => p.direction === "up");
        if (up.length) {
          toast.warning(
            up.length === 1 ? t("priceUpOne", { name: up[0].name }) : t("priceUpMany", { count: up.length }),
          );
        }
        if (s.ruleFallbacks) toast.warning(t("ruleFallbacks", { count: s.ruleFallbacks }));
        refresh();
      },
      onError: (e) => {
        toast.error(e.message);
        refresh();
      },
    }),
  );
  const connectDemo = useMutation(
    trpc.scanner.connectDemo.mutationOptions({
      onSuccess: ({ id }) => {
        refresh();
        scan.mutate({ connectionId: id });
      },
      onError: (e) => toast.error(e.message),
    }),
  );
  const recurrences = useMutation(
    trpc.subscription.detectFromExpenses.mutationOptions({
      onSuccess: (r) => {
        toast.success(t("recurrencesDone", r) + (r.known ? t("recurrencesKnown", r) : ""));
        refresh();
      },
      onError: (e) => toast.error(e.message),
    }),
  );
  const disconnect = useMutation(
    trpc.scanner.disconnect.mutationOptions({
      onSuccess: () => {
        toast.success(t("disconnected"));
        refresh();
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  const s = status.data;
  const busy = scan.isPending || connectDemo.isPending;
  const hasDemo = s?.connections.some((c) => c.demo);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="page-title">{t("title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {isKnownError(error) && (
        <p role="alert" className="rounded-2xl border border-line bg-rose px-4 py-3 text-sm text-ink">
          {t(`err_${error}`)}
        </p>
      )}

      {s && !hasFeature(s.plan, "emailScanner") && (
        <p className="rounded-2xl border border-line bg-butter px-4 py-3 text-sm text-ink">
          {t("locked", { plan: planName(s.plan) })}{" "}
          <a href="/settings/billing" className="font-medium underline">
            {tc("seePlans")}
          </a>
        </p>
      )}

      {/* Connect */}
      <section aria-labelledby="connect-h" className="space-y-3">
        <h2 id="connect-h" className="text-sm font-semibold">{t("connectInbox")}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <ConnectCard
            icon={<Mail className="size-5" />}
            title="Gmail"
            body={
              s?.googleConfigured ? t("gmailBody") : s?.sampleInbox ? t("gmailNeedsKeys") : t("gmailNotSetUp")
            }
          >
            <a
              href="/api/scanner/connect"
              aria-disabled={!s?.googleConfigured || !canEdit}
              className={buttonVariants({
                variant: "outline",
                className: cn("w-full", (!s?.googleConfigured || !canEdit) && "pointer-events-none opacity-50"),
              })}
            >
              {t("connectGmail")}
            </a>
          </ConnectCard>
          <ConnectCard icon={<Mail className="size-5" />} title="Outlook" body={s?.microsoftConfigured ? t("outlookBody") : t("gmailNotSetUp")}>
            <a
              href="/api/scanner/outlook/connect"
              aria-disabled={!s?.microsoftConfigured || !canEdit}
              className={buttonVariants({
                variant: "outline",
                className: cn("w-full", (!s?.microsoftConfigured || !canEdit) && "pointer-events-none opacity-50"),
              })}
            >
              {t("connectOutlook")}
            </a>
          </ConnectCard>
          {s?.sampleInbox && (
            <ConnectCard
              icon={<Inbox className="size-5" />}
              title={t("sampleInbox")}
              body={t("sampleBody")}
            >
              <Button
                className="w-full"
                disabled={!canEdit || busy || hasDemo || !hasFeature(s.plan, "emailScanner")}
                onClick={() => connectDemo.mutate()}
              >
                {hasDemo ? t("connected") : t("sampleScan")}
              </Button>
            </ConnectCard>
          )}
        </div>
        {s && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {s.detector.kind === "claude" ? (
              <>
                <Sparkles className="size-3.5" /> {t("readByClaude", { model: s.detector.model })}
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5" /> {t("readByRules")}
                {s.sampleInbox && ` ${t("addClaudeKey")}`}
              </>
            )}
          </p>
        )}
      </section>

      {busy && <ScanProgress />}

      {/* Connected inboxes */}
      {status.isPending ? (
        <Skeleton className="h-20 w-full rounded-2xl" />
      ) : (
        s &&
        s.connections.length > 0 && (
          <section aria-labelledby="inboxes-h" className="space-y-3">
            <h2 id="inboxes-h" className="text-sm font-semibold">{t("connectedInboxes")}</h2>
            <ul className="divide-y panel">
              {s.connections.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span className="flex size-9 items-center justify-center rounded-2xl border border-line bg-sun text-ink">
                    {c.demo ? <Inbox className="size-4" /> : <Mail className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.demo ? "Sample inbox" : c.email}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.scanStatus === "FAILED"
                        ? "Last scan failed"
                        : c.lastScanAt
                          ? `Scanned ${relativeDays(c.lastScanAt)} · ${c.subscriptionsFound} found so far · re-scanned weekly`
                          : "Not scanned yet"}
                    </span>
                  </span>
                  {canEdit && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => scan.mutate({ connectionId: c.id })}>
                        <RefreshCw className={cn(scan.isPending && scan.variables?.connectionId === c.id && "animate-spin")} />
                        Scan now
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={disconnect.isPending}
                        onClick={() => disconnect.mutate({ connectionId: c.id })}
                      >
                        <Unplug /> Disconnect
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      {/* Bank statement */}
      <section aria-labelledby="statement-h" className="space-y-3">
        <h2 id="statement-h" className="text-sm font-semibold">{t("fromStatement")}</h2>
        <StatementImport canEdit={canEdit} />
      </section>

      {/* Recurring charges in the expenses already on file */}
      <section aria-labelledby="recurrences-h" className="space-y-3">
        <h2 id="recurrences-h" className="text-sm font-semibold">{t("fromExpenses")}</h2>
        <div className="panel flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t("fromExpensesBody")}</p>
          <Button variant="outline" disabled={!canEdit || recurrences.isPending} onClick={() => recurrences.mutate()}>
            <RefreshCw className={cn(recurrences.isPending && "animate-spin")} /> {t("findRecurrences")}
          </Button>
        </div>
      </section>

      {/* Review */}
      {s && (
        <section aria-labelledby="review-h" className="space-y-3">
          <h2 id="review-h" className="text-sm font-semibold">{t("waitingReview")}</h2>
          <ScanResults pending={s.pending} canEdit={canEdit} />
        </section>
      )}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        {t("privacy")}
      </p>
    </div>
  );
}

function ConnectCard({
  icon,
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col panel p-5">
      <span className="flex size-9 items-center justify-center rounded-2xl border border-line bg-sun text-ink">{icon}</span>
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-1 mb-4 flex-1 text-sm text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}
