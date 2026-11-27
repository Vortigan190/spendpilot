import { NextResponse } from "next/server";
import { plansWith } from "@/lib/plans";
import { cronAuthorized } from "@/server/lib/cron";
import { db } from "@/server/lib/db";
import { sendMonthlyReport } from "@/server/reports/send";
import { postSlackReport } from "@/server/slack/deliver";

// The 1st of each month: last month's report to owners, admins and managers of Pro workspaces.

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const orgs = await db.organization.findMany({ where: { plan: { in: plansWith("reports") } }, select: { id: true } });
  const results = [];
  for (const org of orgs) {
    try {
      const mail = await sendMonthlyReport(org.id);
      // The Slack post needs a report: skipped when the month had no data.
      const slack = "skipped" in mail && mail.skipped === "no data" ? {} : await postSlackReport(org.id, mail.period);
      results.push({ org: org.id, ...mail, ...slack });
    } catch (err) {
      results.push({ org: org.id, error: err instanceof Error ? err.message : "failed" });
    }
  }
  return NextResponse.json({ orgs: results.length, results });
}
