"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, Mail, RefreshCw, ShieldCheck, Sparkles, Unplug } from "lucide-react";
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

const ERRORS: Record<string, string> = {
  google_not_configured: "Gmail isn't set up yet: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env, then restart.",
  access_denied: "Google access was declined, so nothing was connected.",
  state_mismatch: "The Google sign-in expired or came from another tab. Start again from this page.",
  forbidden: "Only editors can connect an inbox.",
  missing_code: "Google didn't return an authorization code. Try again.",
  google_exchange_failed: "Google sign-in worked but the connection failed. Check the OAuth client settings and try again.",
};

export function ScannerView({ error }: { error?: string }) {
  const trpc = useTRPC();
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
          `Scanned ${s.scanned} emails: ${s.imported.length} new subscription${s.imported.length === 1 ? "" : "s"}` +
            (tracked ? `, ${tracked} already tracked` : ""),
        );
        const up = s.priceChanges.filter((p) => p.direction === "up");
        if (up.length) {
          toast.warning(
            up.length === 1
              ? `${up[0].name} costs more than the price you had. See Alerts.`
              : `${up.length} subscriptions cost more than the prices you had. See Alerts.`,
          );
        }
        if (s.ruleFallbacks) toast.warning(`${s.ruleFallbacks} emails were read with the built-in rules because Claude didn't answer.`);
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
  const disconnect = useMutation(
    trpc.scanner.disconnect.mutationOptions({
      onSuccess: () => {
        toast.success("Inbox disconnected. Its access tokens were deleted.");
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
        <h1 className="text-2xl font-semibold">Scanner</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Find your subscriptions from email receipts or from a bank statement. You review every find before it&apos;s
          added.
        </p>
      </div>

      {error && ERRORS[error] && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {ERRORS[error]}
        </p>
      )}

      {s && !hasFeature(s.plan, "emailScanner") && (
        <p className="rounded-xl border bg-accent px-4 py-3 text-sm text-accent-foreground">
          The email scanner is on the Starter and Pro plans. On {planName(s.plan)} you can still add subscriptions by
          hand.{" "}
          <a href="/settings/billing" className="font-medium underline">
            See plans
          </a>
        </p>
      )}

      {/* Connect */}
      <section aria-labelledby="connect-h" className="space-y-3">
        <h2 id="connect-h" className="text-sm font-semibold">Connect an inbox</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <ConnectCard
            icon={<Mail className="size-5" />}
            title="Gmail"
            body={
              s?.googleConfigured
                ? "Read-only access to receipts. Disconnect any time."
                : s?.sampleInbox
                  ? "Needs Google OAuth keys in .env."
                  : "Not set up on this server yet."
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
              Connect Gmail
            </a>
          </ConnectCard>
          <ConnectCard icon={<Mail className="size-5" />} title="Outlook" body="Microsoft 365 and Outlook.com inboxes.">
            <Button variant="outline" className="w-full" disabled>
              Coming soon
            </Button>
          </ConnectCard>
          {s?.sampleInbox && (
            <ConnectCard
              icon={<Inbox className="size-5" />}
              title="Sample inbox"
              body="11 example emails: receipts, a newsletter, a shipping notice. Try the scanner without real mail."
            >
              <Button
                className="w-full"
                disabled={!canEdit || busy || hasDemo || !hasFeature(s.plan, "emailScanner")}
                onClick={() => connectDemo.mutate()}
              >
                {hasDemo ? "Connected" : "Scan the sample inbox"}
              </Button>
            </ConnectCard>
          )}
        </div>
        {s && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {s.detector.kind === "claude" ? (
              <>
                <Sparkles className="size-3.5" /> Receipts are read by Claude ({s.detector.model}).
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5" /> Receipts are read by built-in rules.
                {s.sampleInbox && " Add ANTHROPIC_API_KEY to read them with Claude."}
              </>
            )}
          </p>
        )}
      </section>

      {busy && <ScanProgress />}

      {/* Connected inboxes */}
      {status.isPending ? (
        <Skeleton className="h-20 w-full rounded-xl" />
      ) : (
        s &&
        s.connections.length > 0 && (
          <section aria-labelledby="inboxes-h" className="space-y-3">
            <h2 id="inboxes-h" className="text-sm font-semibold">Connected inboxes</h2>
            <ul className="divide-y rounded-xl border bg-card">
              {s.connections.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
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
        <h2 id="statement-h" className="text-sm font-semibold">From a bank statement</h2>
        <StatementImport canEdit={canEdit} />
      </section>

      {/* Review */}
      {s && (
        <section aria-labelledby="review-h" className="space-y-3">
          <h2 id="review-h" className="text-sm font-semibold">Waiting for review</h2>
          <ScanResults pending={s.pending} canEdit={canEdit} />
        </section>
      )}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        SpendPilot only looks at receipts and payment confirmations. It keeps the subscription details it extracts and
        discards the email itself. Access tokens are encrypted with AES-256-GCM.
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
    <div className="flex flex-col rounded-xl border bg-card p-5">
      <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">{icon}</span>
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-1 mb-4 flex-1 text-sm text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}
