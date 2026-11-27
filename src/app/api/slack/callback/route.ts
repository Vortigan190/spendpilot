import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { hasFeature } from "@/lib/plans";
import { canManageMembers } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { connectSlack } from "@/server/slack/deliver";
import { exchangeSlackCode } from "@/server/slack/oauth";

const STATE_COOKIE = "sp_slack_state";

function sameState(a: string | undefined, b: string | null) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Slack redirects here with ?code&state; the webhook it returns is stored encrypted. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const done = (query: string) => {
    const res = NextResponse.redirect(new URL(`/settings/integrations?${query}`, request.url));
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/slack" });
    return res;
  };

  if (url.searchParams.get("error")) return done("slack_error=access_denied");
  if (!sameState(request.cookies.get(STATE_COOKIE)?.value, url.searchParams.get("state"))) return done("slack_error=state_mismatch");
  const member = await getCurrentMember();
  if (!member || !canManageMembers(member.role)) return done("slack_error=forbidden");
  if (!hasFeature(member.organization.plan, "slack")) return done("slack_error=plan");
  const code = url.searchParams.get("code");
  if (!code) return done("slack_error=exchange_failed");

  try {
    const hook = await exchangeSlackCode(code);
    const res = await connectSlack(member.organizationId, member.id, { ...hook, locale: member.locale ?? "it" });
    return done(res.ok ? "slack=connected" : "slack_error=exchange_failed");
  } catch (err) {
    console.error("Slack OAuth callback failed:", err instanceof Error ? err.message : err);
    return done("slack_error=exchange_failed");
  }
}
