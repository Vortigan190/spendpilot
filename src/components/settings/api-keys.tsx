"use client";

import { useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { useTRPC } from "@/trpc/client";

const ENDPOINTS = [
  { method: "GET", path: "/me", key: "ep_me" },
  { method: "GET", path: "/subscriptions", query: "?status=ACTIVE", key: "ep_subscriptions" },
  { method: "GET", path: "/subscriptions/{id}", key: "ep_subscription" },
  { method: "GET", path: "/expenses", query: "?from=2026-11-01&to=2026-11-30", key: "ep_expenses" },
  { method: "POST", path: "/expenses", key: "ep_expensesPost" },
  { method: "GET", path: "/suppliers", key: "ep_suppliers" },
  { method: "GET", path: "/contracts", key: "ep_contracts" },
  { method: "GET", path: "/budgets", key: "ep_budgets" },
] as const;

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre">{children}</pre>;
}

/** API keys and a short reference. Only the owner and admins get here. */
export function ApiKeysSection() {
  const trpc = useTRPC();
  const t = useTranslations("integrations");
  const f = useFormat();
  const queryClient = useQueryClient();
  const { can } = useOrganization();
  const allowed = can("api");
  const list = useQuery(trpc.apiKey.list.queryOptions(undefined, { enabled: allowed }));
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "write">("read");
  const [created, setCreated] = useState<{ id: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  // The address this app answers on, whatever the deployment (empty while rendering on the server).
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const base = `${origin}/api/v1`;

  const refresh = () => queryClient.invalidateQueries(trpc.apiKey.pathFilter());
  const onError = (e: { message: string }) => toast.error(e.message);
  const create = useMutation(
    trpc.apiKey.create.mutationOptions({
      onSuccess: (r) => (setCreated(r), setCopied(false), setName(""), refresh()),
      onError,
    }),
  );
  const revoke = useMutation(
    trpc.apiKey.revoke.mutationOptions({
      onSuccess: (_r, v) => {
        toast.success(t("apiRevoked"));
        setRevoking(null);
        // A key revoked right after it was made: no point showing it any more.
        if (created?.id === v.id) setCreated(null);
        refresh();
      },
      onError,
    }),
  );

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.error(t("apiCopyNow"));
    }
  }

  const keys = list.data?.keys ?? [];
  const max = list.data?.max ?? 10;
  const atMax = keys.length >= max;

  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <KeyRound className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{t("apiTitle")}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{t("apiIntro")}</p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {!allowed ? (
          <UpgradePrompt feature="api" pitch={t("apiPitch")} compact />
        ) : list.isPending ? (
          <Skeleton className="h-24 w-full rounded-lg" />
        ) : (
          <>
            {created && (
              <div className="space-y-2 rounded-lg border border-success/40 bg-success/10 p-3 text-sm">
                <p className="font-medium">{t("apiCreated")}</p>
                <p className="text-muted-foreground">{t("apiCopyNow")}</p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-1.5 font-mono text-xs">{created.key}</code>
                  <Button size="sm" variant="outline" onClick={() => copy(created.key)}>
                    {copied ? <Check /> : <Copy />} {copied ? t("apiCopied") : t("apiCopy")}
                  </Button>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>
                  {t("apiDone")}
                </Button>
              </div>
            )}

            {keys.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("apiNoKeys")}</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {keys.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                    <div className="min-w-40 flex-1">
                      <p className="font-medium [overflow-wrap:anywhere]">
                        {k.name} <span className="ml-1 rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-normal text-muted-foreground">{k.prefix}…</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          t(k.scope === "write" ? "scope_write" : "scope_read"),
                          t("apiCreatedOn", { date: f.day(k.createdAt, true) }),
                          k.createdBy,
                          k.lastUsedAt ? t("apiLastUsed", { date: f.day(k.lastUsedAt, true) }) : t("apiNeverUsed"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {revoking === k.id ? (
                      <span className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <span className="text-xs text-muted-foreground">{t("apiRevokeConfirm", { name: k.name })}</span>
                        <Button size="sm" variant="destructive" disabled={revoke.isPending} onClick={() => revoke.mutate({ id: k.id })}>
                          {t("apiRevoke")}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRevoking(null)}>
                          ✕
                        </Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="ghost" className="ml-auto text-danger" onClick={() => setRevoking(k.id)}>
                        {t("apiRevoke")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {atMax ? (
              <p className="text-sm text-muted-foreground">{t("apiAtMax", { max })}</p>
            ) : (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim()) create.mutate({ name: name.trim(), scope });
                }}
              >
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("apiKeyNamePh")}
                  aria-label={t("apiKeyName")}
                  maxLength={60}
                  className="min-w-40 flex-1"
                />
                <NativeSelect aria-label={t("apiScope")} value={scope} onChange={(e) => setScope(e.target.value as "read" | "write")} className="w-auto">
                  <option value="read">{t("scope_read")}</option>
                  <option value="write">{t("scope_write")}</option>
                </NativeSelect>
                <Button type="submit" disabled={create.isPending || !name.trim()}>
                  {t("apiCreate")}
                </Button>
              </form>
            )}
            {keys.length > 0 && <p className="text-xs text-muted-foreground">{t("apiKeysCount", { count: keys.length, max })}</p>}

            <details className="rounded-lg border px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium">{t("apiHowTo")}</summary>
              <div className="mt-3 space-y-3">
                <div>
                  <p className="text-muted-foreground">{t("apiBase")}</p>
                  <Code>{base}</Code>
                </div>
                <div>
                  <p className="text-muted-foreground">{t("apiAuth")}</p>
                  <Code>{"Authorization: Bearer sp_…"}</Code>
                </div>
                <div>
                  <p className="mb-1 text-muted-foreground">{t("apiEndpoints")}</p>
                  <ul className="space-y-1.5">
                    {ENDPOINTS.map((e) => (
                      <li key={`${e.method} ${e.path}`} className="[overflow-wrap:anywhere]">
                        <code className="font-mono text-xs">
                          <span className={e.method === "POST" ? "text-forecast" : "text-primary"}>{e.method}</span> {e.path}
                          {"query" in e && <span className="text-muted-foreground">{e.query}</span>}
                        </code>
                        <span className="block text-xs text-muted-foreground">{t(e.key)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="text-xs text-muted-foreground">{t("apiPaging")}</p>
                <p className="text-xs text-muted-foreground">{t("apiLimits", { limit: list.data?.rateLimit ?? 120 })}</p>
                <div>
                  <p className="text-xs text-muted-foreground">{t("apiFormat")}</p>
                  <Code>{'{ "error": { "code": "invalid_expense", "message": "amount: …" } }'}</Code>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t("apiPostDefaults")}</p>
                  <p className="mt-2 text-xs font-medium">{t("apiExample")}</p>
                  <Code>
                    {`curl -X POST ${base}/expenses \\
  -H "Authorization: Bearer sp_…" \\
  -H "Content-Type: application/json" \\
  -d '{"description":"Pranzo con cliente","amount":45.5,"expenseDate":"2026-11-27","category":"MEALS","supplierName":"Trattoria Da Mario"}'`}
                  </Code>
                </div>
              </div>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
