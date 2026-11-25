"use client";

import { useActionState } from "react";
import { createClerkWorkspace, type WorkspaceState } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Spec §3.3 step 1: "What's your company name?" (Clerk mode, right after sign-up). */
export function CreateWorkspaceForm({ firstName }: { firstName: string | null }) {
  const [state, action, pending] = useActionState<WorkspaceState, FormData>(createClerkWorkspace, {});
  return (
    <div className="pt-10">
      <h1 className="text-3xl font-semibold tracking-tight">
        {firstName ? `Welcome, ${firstName}. ` : ""}What&apos;s your company name?
      </h1>
      <p className="mt-2 text-muted-foreground">It names your workspace. You can invite the team in a minute.</p>
      <form action={action} className="mt-8 max-w-md space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="company">Company name</Label>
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
          {pending ? "Creating your workspace…" : "Let's find your subscriptions →"}
        </Button>
      </form>
    </div>
  );
}
