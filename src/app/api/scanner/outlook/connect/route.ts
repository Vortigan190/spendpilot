import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { canEdit } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { env, microsoftOAuthConfigured } from "@/server/lib/env";
import { microsoftAuthUrl } from "@/server/scanner/outlook";

/** Its own cookie, so a Gmail and an Outlook connection started in two tabs don't trip over each other. */
const OAUTH_STATE_COOKIE = "sp_oauth_state_ms";

/** Starts the Microsoft OAuth flow. The state cookie guards the callback against CSRF. */
export async function GET(request: Request) {
  const back = (error: string) => NextResponse.redirect(new URL(`/scanner?error=${error}`, request.url));
  const member = await getCurrentMember();
  if (!member) return NextResponse.redirect(new URL("/sign-in?next=/scanner", request.url));
  if (!canEdit(member.role)) return back("forbidden");
  if (!microsoftOAuthConfigured()) return back("microsoft_not_configured");

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(microsoftAuthUrl(state));
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/api/scanner",
    maxAge: 600,
  });
  return res;
}
