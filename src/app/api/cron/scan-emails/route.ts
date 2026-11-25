import { NextResponse } from "next/server";
import { plansWith } from "@/lib/plans";
import { cronAuthorized } from "@/server/lib/cron";
import { db } from "@/server/lib/db";
import { runScan } from "@/server/scanner/scan";

// Weekly re-scan (spec §1.2), called by Vercel Cron.

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const due = await db.emailConnection.findMany({
    where: {
      organization: { plan: { in: plansWith("emailScanner") } },
      scanStatus: { not: "SCANNING" },
      OR: [{ lastScanAt: null }, { lastScanAt: { lt: new Date(Date.now() - 6 * 86_400_000) } }],
    },
    select: { id: true, organizationId: true },
    take: 50,
  });

  const results = [];
  for (const c of due) {
    try {
      const s = await runScan(c.id, c.organizationId, null);
      results.push({ id: c.id, imported: s.imported.length });
    } catch (err) {
      results.push({ id: c.id, error: err instanceof Error ? err.message : "failed" });
    }
  }
  return NextResponse.json({ scanned: results.length, results });
}
