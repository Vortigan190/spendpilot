import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/lib/db";
import { assertClerkConfigured, authSecret, clerkEnabled, env } from "@/server/lib/env";
import { identityFromClerkUser, type Identity } from "./identity";

// Two ways to know who's signed in, one interface for the rest of the app:
// - DEMO (AUTH_MODE=demo): a signed cookie holding the member id.
// - CLERK (AUTH_MODE=clerk): Clerk owns identity (sign-in, verified email);
//   workspaces, members and roles stay in our tables, linked by clerkUserId.

export const SESSION_COOKIE = "sp_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function sign(value: string): string {
  return createHmac("sha256", authSecret()).update(value).digest("base64url");
}

export function encodeSession(memberId: string): string {
  return `${memberId}.${sign(memberId)}`;
}

export function decodeSession(token: string | undefined): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const memberId = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(memberId));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return memberId;
}

/** DEMO only. */
export async function setSession(memberId: string) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(memberId), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** DEMO only (Clerk signs out on the client). */
export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** CLERK: the signed-in person, or null. DEMO: always null (demo users are members already). */
export const getIdentity = cache(async (): Promise<Identity | null> => {
  if (!clerkEnabled()) return null;
  assertClerkConfigured();
  const user = await currentUser();
  return user ? identityFromClerkUser(user) : null;
});

/** The signed-in member with their organization, or null. Cached per request. */
export const getCurrentMember = cache(async () => {
  if (clerkEnabled()) {
    assertClerkConfigured();
    const { userId } = await auth();
    if (!userId) return null;
    // Several workspaces per person come with multi-workspace (spec Tier 3);
    // until then the first one they joined is the active one.
    return db.member.findFirst({
      where: { clerkUserId: userId },
      include: { organization: true },
      orderBy: { createdAt: "asc" },
    });
  }
  const memberId = decodeSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!memberId) return null;
  return db.member.findUnique({
    where: { id: memberId },
    include: { organization: true },
  });
});

export type CurrentMember = NonNullable<Awaited<ReturnType<typeof getCurrentMember>>>;

export async function requireMember(): Promise<CurrentMember> {
  const member = await getCurrentMember();
  if (member) return member;
  // Signed in with Clerk but no workspace yet: create one first.
  if (clerkEnabled() && (await auth()).userId) redirect("/onboarding");
  redirect("/sign-in");
}
