"use server";

import { redirect } from "next/navigation";
import { displayName } from "@/server/auth/identity";
import { getCurrentMember, getIdentity } from "@/server/auth/session";
import { companyInput, createWorkspace } from "@/server/onboarding/workspace";

export type WorkspaceState = { error?: string; company?: string };

/** CLERK: first step after sign-up. The account exists; the workspace doesn't yet. */
export async function createClerkWorkspace(_prev: WorkspaceState, formData: FormData): Promise<WorkspaceState> {
  const identity = await getIdentity();
  if (!identity) redirect("/sign-in");
  if (await getCurrentMember()) redirect("/onboarding"); // already has one (double submit)
  if (!identity.email) return { error: "Verify your email address in your account first." };

  const company = String(formData.get("company") ?? "");
  const parsed = companyInput.safeParse({ company });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Your company's name", company };

  await createWorkspace({ name: displayName(identity), email: identity.email, company: parsed.data.company }, identity.userId);
  redirect("/onboarding");
}
