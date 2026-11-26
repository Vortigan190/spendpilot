import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { list } from "@/server/alerts/copy";
import { db } from "@/server/lib/db";
import { logoUrlFor, lookupVendor } from "@/server/lib/constants";
import { normalizeToolName } from "@/server/services/duplicate-detector";
import { audit } from "@/server/services/subscriptions";
import type { BillingCycle } from "@/types";

// Turns reviewed statement candidates into subscriptions. Like the email
// scanner, they land as PENDING_REVIEW: a person confirms what is really theirs.

export interface ImportableCandidate {
  name: string;
  statementText: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  nextRenewal: Date | null;
  lastCharge: Date | null;
  confidence: number;
}

export async function importStatementCandidates(
  orgId: string,
  actorId: string | null,
  candidates: ImportableCandidate[],
): Promise<{ imported: { id: string; name: string }[]; skipped: string[] }> {
  const existing = await db.saasSubscription.findMany({
    where: { organizationId: orgId, archivedAt: null },
    select: { name: true },
  });
  const tracked = new Set(existing.map((s) => normalizeToolName(s.name.toLowerCase())));

  const imported: { id: string; name: string }[] = [];
  const skipped: string[] = [];

  for (const c of candidates) {
    const key = normalizeToolName(c.name.toLowerCase());
    if (tracked.has(key)) {
      skipped.push(c.name);
      continue;
    }
    tracked.add(key); // the same statement listing it twice

    const vendor = lookupVendor(c.name);
    const category = vendor
      ? await db.category.findFirst({ where: { organizationId: orgId, name: vendor.category }, select: { id: true } })
      : null;

    const sub = await db.saasSubscription.create({
      data: {
        organizationId: orgId,
        name: c.name,
        website: vendor ? `https://${vendor.domain}` : null,
        logoUrl: logoUrlFor(vendor?.domain),
        amount: c.amount,
        currency: c.currency,
        billingCycle: c.billingCycle,
        nextRenewalDate: c.nextRenewal,
        lastPaymentDate: c.lastCharge,
        categoryId: category?.id ?? null,
        status: "PENDING_REVIEW",
        source: "BANK_STATEMENT",
        confidence: c.confidence,
        cancellationUrl: vendor?.cancellationUrl ?? null,
        notes: `Found on a statement as "${c.statementText.slice(0, 120)}".`,
        priceHistory: {
          create: {
            amount: c.amount,
            currency: c.currency,
            billingCycle: c.billingCycle,
            detectedAt: c.lastCharge ?? new Date(),
            source: "statement",
          },
        },
      },
      select: { id: true, name: true },
    });
    imported.push(sub);
  }

  if (imported.length) {
    await audit(orgId, actorId, "statement.imported", "organization", orgId, {
      imported: imported.length,
      names: imported.map((i) => i.name),
    });
    const names = imported.map((i) => i.name);
    await db.alert.create({
      data: {
        organizationId: orgId,
        type: "NEW_SUBSCRIPTION_FOUND",
        severity: "INFO",
        title: `${imported.length} subscription${imported.length === 1 ? "" : "s"} from your statement`,
        message: `${names.slice(0, 4).join(", ")}${names.length > 4 ? ` and ${names.length - 4} more` : ""}. Confirm the ones that are yours.`,
        copyKey: "statementFound",
        copyParams: { count: imported.length, names: list(names) } as Prisma.InputJsonValue,
        dedupeKey: `statement:${orgId}:${Date.now()}`,
        scheduledFor: new Date(),
      },
    });
  }
  return { imported, skipped };
}
