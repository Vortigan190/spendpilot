"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { setSession } from "@/server/auth/session";
import { assertDemoAuthAllowed } from "@/server/lib/env";
import { acceptInvite } from "@/server/team/invites";

const input = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().max(80).optional(),
});

export async function acceptInviteAction(formData: FormData) {
  assertDemoAuthAllowed(); // with Clerk, accepting will require signing in first
  const { token, name } = input.parse({ token: formData.get("token"), name: formData.get("name") || undefined });

  let memberId: string;
  try {
    memberId = await acceptInvite(token, name ?? null);
  } catch {
    redirect(`/invite/${encodeURIComponent(token)}?error=used`);
  }
  await setSession(memberId);
  redirect("/dashboard?welcome=1");
}
