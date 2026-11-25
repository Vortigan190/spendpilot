"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { clearSession, setSession } from "@/server/auth/session";
import { db } from "@/server/lib/db";
import { assertDemoAuthAllowed } from "@/server/lib/env";
import { createWorkspace, signUpInput } from "@/server/onboarding/workspace";

const safeNext = (next: unknown) =>
  typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

export async function signInAsDemo(formData: FormData) {
  assertDemoAuthAllowed();
  const memberId = z.string().cuid().parse(formData.get("memberId"));
  const member = await db.member.findUnique({ where: { id: memberId }, select: { id: true } });
  if (!member) redirect("/sign-in?error=unknown");
  await setSession(member.id);
  redirect(safeNext(formData.get("next")));
}

export type SignUpState = { errors?: Partial<Record<"name" | "email" | "company", string>>; values?: Record<string, string> };

/** DEMO sign-up: creates a workspace and signs its owner in. Clerk replaces this. */
export async function signUp(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  assertDemoAuthAllowed();
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    company: String(formData.get("company") ?? ""),
  };
  const parsed = signUpInput.safeParse(values);
  if (!parsed.success) {
    const errors: SignUpState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<SignUpState["errors"]>;
      errors[key] ??= issue.message;
    }
    return { errors, values };
  }
  const { memberId } = await createWorkspace(parsed.data);
  await setSession(memberId);
  redirect("/onboarding");
}

export async function signOut() {
  await clearSession();
  redirect("/sign-in");
}
