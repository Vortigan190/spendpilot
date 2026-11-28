"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { CalendarPlus, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";

const HOW = ["feedHowGoogle", "feedHowOutlook", "feedHowApple"] as const;

/**
 * "Add to my calendar": makes (or replaces, or removes) the private address
 * that calendar apps subscribe to. The address is shown once, right after it
 * is made, because only its hash is stored.
 */
export function CalendarFeedDialog() {
  const trpc = useTRPC();
  const t = useTranslations("calendar");
  const f = useFormat();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const status = useQuery(trpc.calendar.feed.queryOptions(undefined, { enabled: open }));

  const refresh = () => queryClient.invalidateQueries(trpc.calendar.feed.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);
  const create = useMutation(
    trpc.calendar.createFeed.mutationOptions({
      onSuccess: (r) => {
        setUrl(r.url);
        setCopied(false);
        refresh();
      },
      onError,
    }),
  );
  const revoke = useMutation(
    trpc.calendar.revokeFeed.mutationOptions({
      onSuccess: () => {
        setUrl(null);
        toast.success(t("feedRevoked"));
        refresh();
      },
      onError,
    }),
  );

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      toast.error(t("feedCopyFailed"));
    }
  }

  const feed = status.data?.feed;
  const busy = create.isPending || revoke.isPending;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <CalendarPlus /> {t("connect")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          // The address isn't kept around once the window is closed.
          if (!next) setUrl(null);
        }}
        // "Last read" may have changed since the window was last open.
        onOpenChangeComplete={(isOpen) => isOpen && refresh()}
      >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("feedTitle")}</DialogTitle>
          <DialogDescription>{t("feedIntro")}</DialogDescription>
        </DialogHeader>

        {status.isPending ? (
          <Skeleton className="h-24 w-full rounded-lg" />
        ) : !status.data?.allowed ? (
          <UpgradePrompt feature="calendarSync" pitch={t("feedPitch")} compact />
        ) : (
          <div className="space-y-4">
            {url ? (
              <div className="space-y-2 rounded-2xl border-2 border-line bg-mint text-ink p-3">
                <p className="text-sm font-medium">{t("feedCreated")}</p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={url}
                    aria-label={t("feedAddress")}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-8 min-w-0 flex-1 rounded-md border-2 bg-card px-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                  <Button size="sm" variant="outline" onClick={copy}>
                    {copied ? <Check /> : <Copy />} {copied ? t("feedCopied") : t("feedCopy")}
                  </Button>
                </div>
              </div>
            ) : feed ? (
              <p className="rounded-lg bg-muted/60 p-3 text-sm">
                <span className="font-medium">{t("feedActive", { date: f.day(feed.createdAt, true) })}</span>{" "}
                <span className="text-muted-foreground">
                  {feed.lastFetchedAt ? t("feedLastRead", { date: `${f.day(feed.lastFetchedAt, true)}, ${f.time(feed.lastFetchedAt)}` }) : t("feedNeverRead")}
                </span>
              </p>
            ) : null}

            <div>
              <p className="eyebrow text-[10px] text-muted-foreground">{t("feedHow")}</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {HOW.map((key) => (
                  <li key={key}>{t(key)}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">{t("feedSlow")}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t-2 pt-4">
              {feed || url ? (
                <>
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => create.mutate()}>
                    {t("feedReplace")}
                  </Button>
                  <span className="text-xs text-muted-foreground">{t("feedReplaceNote")}</span>
                  <Button variant="ghost" size="sm" className="text-danger sm:ml-auto" disabled={busy} onClick={() => revoke.mutate()}>
                    {t("feedRevoke")}
                  </Button>
                </>
              ) : (
                <Button disabled={busy} onClick={() => create.mutate()}>
                  {t("feedCreate")}
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
      </Dialog>
    </>
  );
}
