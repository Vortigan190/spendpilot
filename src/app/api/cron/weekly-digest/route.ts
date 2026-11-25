import { NextResponse } from "next/server";
import { sendWeeklyDigest } from "@/server/alerts/deliver";
import { syncAlerts } from "@/server/alerts/sync";
import { cronAuthorized } from "@/server/lib/cron";
import { db } from "@/server/lib/db";

// Mondays: the week's renewals, the total and the top fixes, to owners and admins.

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const orgs = await db.organization.findMany({ where: { plan: { not: "FREE" } }, select: { id: true } });
  const results = [];
  for (const org of orgs) {
    try {
      await syncAlerts(org.id, { force: true });
      results.push({ org: org.id, ...(await sendWeeklyDigest(org.id)) });
    } catch (err) {
      results.push({ org: org.id, error: err instanceof Error ? err.message : "failed" });
    }
  }
  return NextResponse.json({ orgs: results.length, results });
}
