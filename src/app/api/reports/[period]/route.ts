import { NextResponse } from "next/server";
import { currentLocale } from "@/i18n/server";
import { hasFeature } from "@/lib/plans";
import { getCurrentMember } from "@/server/auth/session";
import { upgradeMsgIn } from "@/server/lib/server-messages";
import { availablePeriods, getReport } from "@/server/reports/load";
import { isPeriod } from "@/server/reports/monthly";
import { reportFileName, reportPdf } from "@/server/reports/pdf";

// One month's report as a PDF, in the reader's language. Made and stored the
// first time someone asks for it; the same stored numbers every time after.

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(_request: Request, { params }: RouteContext<"/api/reports/[period]">) {
  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locale = await currentLocale();
  if (!hasFeature(member.organization.plan, "reports")) {
    return NextResponse.json({ error: upgradeMsgIn(locale, "reports") }, { status: 403 });
  }
  const { period } = await params;
  if (!isPeriod(period) || !(await availablePeriods(member.organizationId)).includes(period)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { report } = await getReport(member.organizationId, period);
  const pdf = await reportPdf(report, locale);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${reportFileName(period, locale)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
