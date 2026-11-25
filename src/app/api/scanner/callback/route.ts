import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { canEdit } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { db } from "@/server/lib/db";
import { encryptToken } from "@/server/lib/token-crypto";
import { exchangeCode, fetchGoogleEmail } from "@/server/scanner/gmail";
import { audit } from "@/server/services/subscriptions";

const STATE_COOKIE = "sp_oauth_state";

function sameState(a: string | undefined, b: string | null) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Google redirects here with ?code&state. Stores encrypted tokens, never the inbox. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const done = (query: string) => {
    const res = NextResponse.redirect(new URL(`/scanner?${query}`, request.url));
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/scanner" });
    return res;
  };

  if (url.searchParams.get("error")) return done("error=access_denied");
  if (!sameState(request.cookies.get(STATE_COOKIE)?.value, url.searchParams.get("state"))) {
    return done("error=state_mismatch");
  }
  const member = await getCurrentMember();
  if (!member || !canEdit(member.role)) return done("error=forbidden");
  const code = url.searchParams.get("code");
  if (!code) return done("error=missing_code");

  try {
    const tokens = await exchangeCode(code);
    const email = await fetchGoogleEmail(tokens.access_token);
    const data = {
      provider: "GMAIL" as const,
      memberId: member.id,
      accessToken: encryptToken(tokens.access_token),
      // Google only returns a refresh token on first consent; keep the old one otherwise.
      ...(tokens.refresh_token && { refreshToken: encryptToken(tokens.refresh_token) }),
      tokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
      scanStatus: "IDLE" as const,
    };
    const conn = await db.emailConnection.upsert({
      where: { organizationId_email: { organizationId: member.organizationId, email } },
      create: { ...data, organizationId: member.organizationId, email },
      update: data,
    });
    await audit(member.organizationId, member.id, "scanner.connected", "emailConnection", conn.id, { provider: "gmail" });
    return done(`connected=${conn.id}`);
  } catch (err) {
    console.error("Gmail OAuth callback failed:", err instanceof Error ? err.message : err);
    return done("error=google_exchange_failed");
  }
}
