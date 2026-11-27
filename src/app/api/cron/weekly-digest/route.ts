import { NextResponse } from "next/server";
import { plansWith } from "@/lib/plans";
import { sendWeeklyDigest } from "@/server/alerts/deliver";
import { syncAlerts } from "@/server/alerts/sync";
import { cronAuthorized } from "@/server/lib/cron";
import { db } from "@/server/lib/db";
import { postSlackDigest } from "@/server/slack/deliver";

// Mondays: the week's renewals, the total and the top fixes, to owners and admins.

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const orgs = await db.organization.findMany({ where: { plan: { in: plansWith("renewalAlerts") } }, select: { id: true } });
  const results = [];
  for (const org of orgs) {
    try {
      await syncAlerts(org.id, { force: true });
      results.push({ org: org.id, ...(await sendWeeklyDigest(org.id)), ...(await postSlackDigest(org.id)) });
    } catch (err) {
      results.push({ org: org.id, error: err instanceof Error ? err.message : "failed" });
    }
  }
  return NextResponse.json({ orgs: results.length, results });
}
