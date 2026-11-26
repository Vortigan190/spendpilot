"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createClerkWorkspace, type WorkspaceState } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Spec §3.3 step 1: "What's your company name?" (Clerk mode, right after sign-up). */
export function CreateWorkspaceForm({ firstName }: { firstName: string | null }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(createClerkWorkspace, {});
  return (
    <div className="pt-10">
      <h1 className="text-3xl font-semibold tracking-tight">
        {firstName ? t("welcomeName", { name: firstName }) : ""}
        {t("whatsCompany")}
      </h1>
      <p className="mt-2 text-muted-foreground">{t("namesWorkspace")}</p>
      <form action={action} className="mt-8 max-w-md space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="company">{t("companyName")}</Label>
          <Input
            id="company"
            name="company"
            defaultValue={state.company}
            placeholder="Acme Corp"
            autoComplete="organization"
            maxLength={80}
            required
            aria-invalid={!!state.error}
          />
          {state.error && (
            <p className="text-xs text-destructive" role="alert">
              {state.error}
            </p>
          )}
        </div>
        <Button type="submit" disabled={pending} className="h-10">
          {pending ? t("creating") : t("findSubs")}
        </Button>
      </form>
    </div>
  );
}
