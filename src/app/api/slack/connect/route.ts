import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { hasFeature } from "@/lib/plans";
import { canManageMembers } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { env, slackOAuthConfigured } from "@/server/lib/env";
import { slackAuthUrl } from "@/server/slack/oauth";

const SLACK_STATE_COOKIE = "sp_slack_state";

/** Starts "Add to Slack". The state cookie guards the callback against CSRF. */
export async function GET(request: Request) {
  const back = (error: string) => NextResponse.redirect(new URL(`/settings/integrations?slack_error=${error}`, request.url));
  const member = await getCurrentMember();
  if (!member) return NextResponse.redirect(new URL("/sign-in?next=/settings/integrations", request.url));
  if (!canManageMembers(member.role)) return back("forbidden");
  if (!hasFeature(member.organization.plan, "slack")) return back("plan");
  if (!slackOAuthConfigured()) return back("not_configured");

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(slackAuthUrl(state));
  res.cookies.set(SLACK_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/api/slack",
    maxAge: 600,
  });
  return res;
}
