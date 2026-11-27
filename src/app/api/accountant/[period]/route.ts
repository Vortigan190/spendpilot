import { NextResponse } from "next/server";
import { currentLocale } from "@/i18n/server";
import { hasFeature } from "@/lib/plans";
import { accountantPackage } from "@/server/accountant/package";
import { getCurrentMember } from "@/server/auth/session";
import { upgradeMsgIn } from "@/server/lib/server-messages";
import { availablePeriods } from "@/server/reports/load";
import { isPeriod } from "@/server/reports/monthly";
import { audit } from "@/server/services/subscriptions";

// The month's package for the accountant: a ZIP with the invoices, the
// expenses, the software charges and a summary by category. Made on the fly.

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ period: string }> }) {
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

  const { bytes, fileName } = await accountantPackage(member.organizationId, period, locale);
  await audit(member.organizationId, member.id, "invoice.package_downloaded", "accountantPackage", period, { name: period });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
