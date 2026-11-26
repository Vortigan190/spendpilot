import { NextResponse } from "next/server";
import { hasFeature, needsPlan, upgradeMessage } from "@/lib/plans";
import { canEdit } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { db } from "@/server/lib/db";
import { parseStatementCsv, type StatementRow } from "@/server/statements/csv";
import { readPdfStatement } from "@/server/statements/read-pdf";
import { findRecurring, splitKnown } from "@/server/statements/recurring";

// Reads an uploaded statement and answers with the recurring charges it
// found. Nothing is saved here: the person picks what to import, and the
// file itself is never stored.

export const maxDuration = 120;

const MAX_BYTES = 4 * 1024 * 1024;
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

const isPdf = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) return fail(401, "Sign in first.");
  if (!canEdit(member.role)) return fail(403, "Viewers can't import statements.");
  const plan = member.organization.plan;
  if (needsPlan(plan)) return fail(403, "Choose a plan first.");
  if (!hasFeature(plan, "bankStatements")) return fail(403, upgradeMessage("bankStatements"));

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "Send the statement as a file.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "No file attached.");
  if (file.size === 0) return fail(400, "That file is empty.");
  if (file.size > MAX_BYTES) return fail(413, "That file is too big: statements up to 4 MB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  let rows: StatementRow[] = [];
  let currency: string | null = null;
  let skipped = 0;
  let readBy: "csv" | "claude" = "csv";

  if (isPdf(bytes)) {
    readBy = "claude";
    let read;
    try {
      read = await readPdfStatement(bytes);
    } catch (err) {
      console.error("[statements] PDF read failed:", err instanceof Error ? err.message : err);
      return fail(502, "Couldn't read that PDF. Try the CSV your bank also offers.");
    }
    if (!read) {
      return fail(
        422,
        "PDF statements need the AI reader, which isn't set up on this server. Upload the CSV your bank also offers.",
      );
    }
    rows = read.rows;
    currency = read.currency;
  } else {
    const parsed = parseStatementCsv(new TextDecoder("utf-8").decode(bytes));
    rows = parsed.rows;
    currency = parsed.currency;
    skipped = parsed.skipped;
  }

  if (!rows.length) {
    return fail(422, "No charges found in that file. It should be a statement export with a date, a description and an amount.");
  }

  const candidates = findRecurring(rows);
  const tracked = await db.saasSubscription.findMany({
    where: { organizationId: member.organizationId, archivedAt: null },
    select: { name: true },
  });
  const { fresh, known } = splitKnown(candidates, tracked.map((t) => t.name));

  return NextResponse.json({
    charges: rows.length,
    skipped,
    readBy,
    currency: currency ?? "USD",
    currencyKnown: !!currency,
    found: fresh.map((c) => ({
      key: c.key,
      name: c.name,
      statementText: c.statementText,
      amount: c.amount,
      billingCycle: c.billingCycle,
      occurrences: c.occurrences,
      lastCharge: c.lastCharge.toISOString(),
      nextRenewal: c.nextRenewal?.toISOString() ?? null,
      confidence: c.confidence,
      varying: c.varying,
    })),
    alreadyTracked: known.map((c) => c.name),
  });
}
