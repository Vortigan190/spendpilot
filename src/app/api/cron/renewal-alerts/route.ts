import { NextResponse } from "next/server";
import { plansWith } from "@/lib/plans";
import { sendDailyAlerts } from "@/server/alerts/deliver";
import { syncAlerts } from "@/server/alerts/sync";
import { cronAuthorized } from "@/server/lib/cron";
import { db } from "@/server/lib/db";
import { postSlackAlerts } from "@/server/slack/deliver";

// Daily: refresh every paying org's alerts, then send each person at most one
// email with what concerns them (spec §1.2 "Renewal Alerts"), and post the
// new ones in the workspace's Slack channel (Pro).

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const orgs = await db.organization.findMany({ where: { plan: { in: plansWith("renewalAlerts") } }, select: { id: true } });
  const results = [];
  for (const org of orgs) {
    try {
      const sync = await syncAlerts(org.id, { force: true });
      const mail = await sendDailyAlerts(org.id);
      const slack = await postSlackAlerts(org.id);
      results.push({ org: org.id, ...sync, ...mail, ...slack });
    } catch (err) {
      results.push({ org: org.id, error: err instanceof Error ? err.message : "failed" });
    }
  }
  return NextResponse.json({ orgs: results.length, results });
}
