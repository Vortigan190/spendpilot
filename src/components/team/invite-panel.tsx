"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useTRPC } from "@/trpc/client";
import type { Role } from "@/types";

export function CopyLinkButton({ url }: { url: string }) {
  const t = useTranslations("team");
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt(t("copyPrompt"), url);
        }
      }}
    >
      {copied ? <Check /> : <Copy />} {copied ? t("copied") : t("copyLink")}
    </Button>
  );
}

type Result = {
  created: { email: string; url: string; delivered: boolean }[];
  skipped: { email: string; reason: string; code: "member" | "pending" | "invalid" }[];
};

export function InvitePanel({ myRole, onDone }: { myRole: Role; onDone?: () => void }) {
  const trpc = useTRPC();
  const t = useTranslations("team");
  const queryClient = useQueryClient();
  const [emails, setEmails] = useState("");
  const [role, setRole] = useState<"ADMIN" | "MANAGER" | "EDITOR" | "VIEWER">("EDITOR");
  const [accountant, setAccountant] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const invite = useMutation(
    trpc.team.invite.mutationOptions({
      onSuccess: (r) => {
        setResult(r);
        setEmails("");
        queryClient.invalidateQueries(trpc.team.pathFilter());
        if (r.created.length) toast.success(t("invited", { count: r.created.length }));
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  return (
    <section aria-label={t("inviteAria")} className="panel p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          invite.mutate({ emails, role: accountant ? "VIEWER" : role, accountant });
        }}
        className="grid gap-4 md:grid-cols-[1fr_12rem]"
      >
        <div className="space-y-1.5">
          <Label htmlFor="invite-emails">{t("emailAddresses")}</Label>
          <Textarea
            id="invite-emails"
            rows={2}
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            placeholder="ana@acme.com, bo@acme.com"
            required
          />
          <p className="text-xs text-muted-foreground">{t("emailsHint")}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="invite-role">{t("role")}</Label>
          <NativeSelect id="invite-role" value={accountant ? "VIEWER" : role} disabled={accountant} onChange={(e) => setRole(e.target.value as typeof role)}>
            <option value="VIEWER">{t("roleViewer")}</option>
            <option value="EDITOR">{t("roleEditor")}</option>
            <option value="MANAGER">{t("roleManager")}</option>
            {myRole === "OWNER" && <option value="ADMIN">{t("roleAdmin")}</option>}
          </NativeSelect>
          <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs">
            <input type="checkbox" checked={accountant} onChange={(e) => setAccountant(e.target.checked)} className="mt-0.5 size-3.5 accent-primary" />
            <span>
              <span className="font-medium">{t("inviteAccountant")}</span>
              <span className="block text-muted-foreground">{t("inviteAccountantHint")}</span>
            </span>
          </label>
          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={invite.isPending || !emails.trim()} className="flex-1">
              {invite.isPending ? t("sending") : t("sendInvites")}
            </Button>
            {onDone && (
              <Button type="button" variant="ghost" onClick={onDone}>
                {t("close")}
              </Button>
            )}
          </div>
        </div>
      </form>

      {result && (result.created.length > 0 || result.skipped.length > 0) && (
        <div className="mt-5 space-y-3 border-t pt-4 text-sm">
          {result.created.length > 0 && (
            <ul className="space-y-2">
              {result.created.map((c) => (
                <li key={c.email} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{c.email}</span>{" "}
                    <span className="text-muted-foreground">
                      {c.delivered ? t("inviteEmailed") : t("inviteNotEmailed")}
                    </span>
                  </span>
                  <CopyLinkButton url={c.url} />
                </li>
              ))}
            </ul>
          )}
          {result.skipped.length > 0 && (
            <ul className="space-y-1 text-muted-foreground">
              {result.skipped.map((s) => (
                <li key={s.email}>
                  {t(
                    s.code === "member" ? "skippedMember" : s.code === "pending" ? "skippedPending" : "skippedInvalid",
                    { email: s.email },
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">{t("linksExpire")}</p>
        </div>
      )}
    </section>
  );
}
