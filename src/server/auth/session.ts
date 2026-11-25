import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/lib/db";
import { authSecret, env } from "@/server/lib/env";

// DEMO auth: a signed cookie holding the member id. The rest of the app only
// talks to getCurrentMember(), so swapping in Clerk later touches this file.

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

export async function setSession(memberId: string) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(memberId), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in member with their organization, or null. Cached per request. */
export const getCurrentMember = cache(async () => {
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
  if (!member) redirect("/sign-in");
  return member;
}
