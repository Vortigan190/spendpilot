import { NextResponse } from "next/server";
import { plansWith } from "@/lib/plans";
import { cronAuthorized } from "@/server/lib/cron";
import { db } from "@/server/lib/db";
import { sendMonthlyReport } from "@/server/reports/send";

// The 1st of each month: last month's report to owners, admins and managers of Pro workspaces.

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const orgs = await db.organization.findMany({ where: { plan: { in: plansWith("reports") } }, select: { id: true } });
  const results = [];
  for (const org of orgs) {
    try {
      results.push({ org: org.id, ...(await sendMonthlyReport(org.id)) });
    } catch (err) {
      results.push({ org: org.id, error: err instanceof Error ? err.message : "failed" });
    }
  }
  return NextResponse.json({ orgs: results.length, results });
}
