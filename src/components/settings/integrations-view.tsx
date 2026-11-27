"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { AlertTriangle, ExternalLink, Lock, Send } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { LOCALES, type Locale } from "@/i18n/config";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";
import { ApiKeysSection } from "./api-keys";

const OAUTH_ERRORS = ["access_denied", "state_mismatch", "exchange_failed", "not_configured", "forbidden", "plan"] as const;
const SEND = ["sendAlerts", "sendDigest", "sendReport"] as const;

/** The mark Slack asks integrations to use is theirs; a neutral one stands in. */
function SlackMark() {
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#4A154B] text-lg font-bold text-white">
      #
    </span>
  );
}

export function IntegrationsView() {
  const trpc = useTRPC();
  const t = useTranslations("integrations");
  const f = useFormat();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { org, isAdmin, can } = useOrganization();
  const allowed = isAdmin && can("slack");
  const status = useQuery(trpc.slack.status.queryOptions(undefined, { enabled: allowed }));
  const [url, setUrl] = useState("");
  const [lang, setLang] = useState<Locale>(f.locale);
  const [confirming, setConfirming] = useState(false);

  // Back from "Add to Slack": say how it went, once, and clean the address.
  useEffect(() => {
    const ok = params.get("slack") === "connected";
    const error = params.get("slack_error");
    if (!ok && !error) return;
    if (ok) toast.success(t("connectedToast"));
    else toast.error(t(`oauth_${(OAUTH_ERRORS as readonly string[]).includes(error!) ? error : "exchange_failed"}` as "oauth_exchange_failed"));
    router.replace(pathname);
  }, [params, pathname, router, t]);

  const refresh = () => queryClient.invalidateQueries(trpc.slack.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);
  const connect = useMutation(
    trpc.slack.connectWebhook.mutationOptions({ onSuccess: () => (toast.success(t("connectedToast")), setUrl(""), refresh()), onError }),
  );
  const update = useMutation(trpc.slack.update.mutationOptions({ onSuccess: () => (toast.success(t("saved")), refresh()), onError }));
  const test = useMutation(trpc.slack.test.mutationOptions({ onSuccess: () => (toast.success(t("testSent")), refresh()), onError: (e) => (onError(e), refresh()) }));
  const disconnect = useMutation(
    trpc.slack.disconnect.mutationOptions({ onSuccess: () => (toast.success(t("disconnected")), setConfirming(false), refresh()), onError }),
  );

  const header = (
    <div>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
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

  const conn = status.data?.connection;
  return (
    <div className="max-w-3xl space-y-6">
      {header}
      <section className="panel p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <SlackMark />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{t("slackTitle")}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{t("slackIntro")}</p>
          </div>
        </div>

        <div className="mt-4">
          {!can("slack") ? (
            <UpgradePrompt feature="slack" pitch={t("pitch")} compact />
          ) : status.isPending ? (
            <Skeleton className="h-24 w-full rounded-lg" />
          ) : conn ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/60 p-3 text-sm">
                <p className="font-medium [overflow-wrap:anywhere]">
                  {conn.channel ? t("connected", { channel: conn.channel }) : t("connectedNoChannel")}
                  {conn.teamName && <span className="font-normal text-muted-foreground"> {t("team", { team: conn.teamName })}</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[t("since", { date: f.day(conn.connectedAt, true) }), conn.connectedBy, conn.lastPostedAt ? t("lastPosted", { date: f.day(conn.lastPostedAt, true) }) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {conn.lastError && (
                <p className="flex items-start gap-2 rounded-lg bg-warning/15 p-3 text-sm text-amber-800 dark:text-warning">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {t("errorNote", { error: conn.lastError })}
                </p>
              )}

              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">{t("whatToSend")}</legend>
                {SEND.map((key) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={conn[key]}
                      disabled={update.isPending}
                      onChange={(e) => update.mutate({ [key]: e.target.checked })}
                    />
                    {t(key)}
                  </label>
                ))}
              </fieldset>

              <label className="flex flex-wrap items-center gap-2 text-sm">
                {t("languageLabel")}
                <NativeSelect value={conn.locale} onChange={(e) => update.mutate({ locale: e.target.value })} className="w-auto" disabled={update.isPending}>
                  {LOCALES.map((l) => (
                    <option key={l} value={l}>
                      {t(`lang_${l}`)}
                    </option>
                  ))}
                </NativeSelect>
              </label>

              <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                <Button variant="outline" size="sm" disabled={test.isPending} onClick={() => test.mutate()}>
                  <Send /> {t("test")}
                </Button>
                {conn.configurationUrl && (
                  <a href={conn.configurationUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    <ExternalLink /> {t("manageOnSlack")}
                  </a>
                )}
                {confirming ? (
                  <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
                    <span className="text-sm text-muted-foreground">{t("disconnectConfirm")}</span>
                    <Button variant="destructive" size="sm" disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>
                      {t("disconnect")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                      ✕
                    </Button>
                  </span>
                ) : (
                  <Button variant="ghost" size="sm" className="text-danger sm:ml-auto" onClick={() => setConfirming(true)}>
                    {t("disconnect")}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {status.data?.oauth && (
                <a href="/api/slack/connect" className={buttonVariants()}>
                  {t("addToSlack")}
                </a>
              )}
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (url.trim()) connect.mutate({ url: url.trim(), locale: lang });
                }}
              >
                <p className="text-sm font-medium">{status.data?.oauth ? t("orWebhook") : t("webhookOnly")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("webhookHelp")}{" "}
                  <a href="https://api.slack.com/messaging/webhooks" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    {t("webhookHowTo")}
                  </a>
                </p>
                <Input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={t("webhookPh")}
                  aria-label={t("webhookLabel")}
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="url"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <NativeSelect aria-label={t("languageLabel")} value={lang} onChange={(e) => setLang(e.target.value as Locale)} className="w-auto">
                    {LOCALES.map((l) => (
                      <option key={l} value={l}>
                        {t(`lang_${l}`)}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button type="submit" disabled={connect.isPending || !url.trim()}>
                    {t("connect")}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>
      <ApiKeysSection />
    </div>
  );
}
