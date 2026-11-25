"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getIdentity, setSession } from "@/server/auth/session";
import { assertDemoAuthAllowed, clerkEnabled } from "@/server/lib/env";
import { acceptInvite } from "@/server/team/invites";

const input = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().max(80).optional(),
});

export async function acceptInviteAction(formData: FormData) {
  const { token, name } = input.parse({ token: formData.get("token"), name: formData.get("name") || undefined });
  const used = `/invite/${encodeURIComponent(token)}?error=used`;

  if (clerkEnabled()) {
    // CLERK: must be signed in with the invited address; Clerk keeps the session.
    const identity = await getIdentity();
    if (!identity) redirect(`/sign-in?redirect_url=${encodeURIComponent(`/invite/${token}`)}`);
    try {
      await acceptInvite(token, name ?? null, identity);
    } catch {
      redirect(used);
    }
    redirect("/dashboard?welcome=1");
  }

  assertDemoAuthAllowed();
  let memberId: string;
  try {
    memberId = await acceptInvite(token, name ?? null);
  } catch {
    redirect(used);
  }
  await setSession(memberId);
  redirect("/dashboard?welcome=1");
}
