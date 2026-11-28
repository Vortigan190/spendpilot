import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { list } from "@/server/alerts/copy";
import type { EmailConnection } from "@/generated/prisma/client";
import { db } from "@/server/lib/db";
import { claudeConfigured } from "@/server/lib/env";
import { logoUrlFor, lookupVendor } from "@/server/lib/constants";
import { decryptToken, encryptToken } from "@/server/lib/token-crypto";
import { normalizeToolName } from "@/server/services/duplicate-detector";
import { checkReceiptPrice } from "@/server/services/price-watch";
import { audit } from "@/server/services/subscriptions";
import { claudeDetector } from "./claude-detector";
import { demoSource } from "./demo-inbox";
import { GmailSource, refreshAccessToken } from "./gmail";
import { OutlookSource, refreshMicrosoftToken } from "./outlook";
import { filterKnown, groupDetections } from "./group";
import { ruleDetector } from "./rule-detector";
import type { Detection, EmailSource, RawEmail } from "./types";

// Scan pipeline (spec §2.4): fetch → detect → group → drop known → import
// as PENDING_REVIEW for a person to confirm. Only the extracted fields are
// stored; email bodies never leave this function.

export const DEMO_INBOX_EMAIL = "demo-inbox@acme.test";
const FIRST_SCAN_DAYS = 90;
const RESCAN_DAYS = 7;
const MAX_EMAILS = 500;
const CONCURRENCY = 4;

export interface ScanSummary {
  scanned: number;
  detected: number;
  imported: { id: string; name: string }[];
  alreadyTracked: string[];
  /** Tracked subscriptions whose receipt showed a different price. */
  priceChanges: { name: string; direction: "up" | "down" }[];
  detector: "claude" | "rules";
  ruleFallbacks: number;
}

export const isDemoConnection = (c: Pick<EmailConnection, "provider" | "email">) =>
  c.provider === "OTHER" && c.email === DEMO_INBOX_EMAIL;

async function sourceFor(conn: EmailConnection): Promise<EmailSource> {
  if (isDemoConnection(conn)) return demoSource;
  if (conn.provider !== "GMAIL" && conn.provider !== "OUTLOOK") throw new Error(`${conn.provider} scanning is not available yet`);
  const outlook = conn.provider === "OUTLOOK";

  let accessToken = decryptToken(conn.accessToken);
  const expiresSoon = !conn.tokenExpiresAt || conn.tokenExpiresAt.getTime() < Date.now() + 60_000;
  if (expiresSoon && conn.refreshToken) {
    const refresh = decryptToken(conn.refreshToken);
    const fresh = outlook ? await refreshMicrosoftToken(refresh) : await refreshAccessToken(refresh);
    accessToken = fresh.access_token;
    await db.emailConnection.update({
      where: { id: conn.id },
      data: {
        accessToken: encryptToken(fresh.access_token),
        // Microsoft replaces the refresh token at every use; Google keeps the same one.
        ...(fresh.refresh_token && { refreshToken: encryptToken(fresh.refresh_token) }),
        tokenExpiresAt: new Date(Date.now() + fresh.expires_in * 1000),
      },
    });
  }
  return outlook ? new OutlookSource(accessToken) : new GmailSource(accessToken);
}

/** Run `fn` over items with at most `limit` in flight. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

async function detectAll(emails: RawEmail[]) {
  const useClaude = claudeConfigured();
  let ruleFallbacks = 0;
  const results = await mapLimit(emails, CONCURRENCY, async (email) => {
    if (!useClaude) return ruleDetector.detect(email);
    try {
      return await claudeDetector.detect(email);
    } catch (err) {
      // One failed call shouldn't sink the scan: fall back for this email.
      console.error(`Claude detection failed for ${email.id}:`, err instanceof Error ? err.message : err);
      ruleFallbacks += 1;
      return ruleDetector.detect(email);
    }
  });
  return {
    detections: results.filter((d): d is Detection => d !== null),
    detector: useClaude ? ("claude" as const) : ("rules" as const),
    ruleFallbacks,
  };
}

async function importDetection(orgId: string, d: Detection) {
  const vendor = lookupVendor(d.serviceName);
  const category = vendor
    ? await db.category.findFirst({ where: { organizationId: orgId, name: vendor.category }, select: { id: true } })
    : null;
  return db.saasSubscription.create({
    data: {
      organizationId: orgId,
      name: d.serviceName,
      website: vendor ? `https://${vendor.domain}` : null,
      logoUrl: logoUrlFor(vendor?.domain),
      amount: d.amount,
      currency: d.currency,
      billingCycle: d.billingCycle,
      nextRenewalDate: d.nextRenewal,
      lastPaymentDate: d.emailDate,
      categoryId: category?.id ?? null,
      status: "PENDING_REVIEW",
      source: "EMAIL_SCAN",
      confidence: d.confidence,
      emailMessageId: d.emailId,
      accountEmail: d.accountEmail,
      cancellationUrl: d.cancellationUrl ?? vendor?.cancellationUrl ?? null,
      priceHistory: {
        create: {
          amount: d.amount,
          currency: d.currency,
          billingCycle: d.billingCycle,
          detectedAt: d.emailDate,
          source: "email",
        },
      },
    },
    select: { id: true, name: true },
  });
}

export async function runScan(connectionId: string, orgId: string, actorId: string | null): Promise<ScanSummary> {
  const conn = await db.emailConnection.findFirst({ where: { id: connectionId, organizationId: orgId } });
  if (!conn) throw new Error("Email connection not found");

  await db.emailConnection.update({ where: { id: conn.id }, data: { scanStatus: "SCANNING" } });
  try {
    const days = conn.lastScanAt ? RESCAN_DAYS : FIRST_SCAN_DAYS;
    const since = new Date(Date.now() - days * 86_400_000);
    const emails = await (await sourceFor(conn)).listCandidates(since, MAX_EMAILS);
    const { detections, detector, ruleFallbacks } = await detectAll(emails);

    const grouped = groupDetections(detections);
    // Known = tracked now, waiting for review, or rejected before (archived
    // scanner results are never proposed again).
    const existing = await db.saasSubscription.findMany({
      where: {
        organizationId: orgId,
        OR: [{ archivedAt: null }, { source: "EMAIL_SCAN", status: "CANCELLED" }],
      },
      select: {
        id: true,
        name: true,
        amount: true,
        currency: true,
        billingCycle: true,
        archivedAt: true,
        status: true,
      },
    });
    const fresh = filterKnown(grouped, existing.map((s) => s.name));
    const freshNames = new Set(fresh.map((d) => d.serviceName));

    const imported = [];
    for (const d of fresh) imported.push(await importDetection(orgId, d));

    // Receipts for subscriptions we already track: the price may have moved.
    const plan = (await db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { plan: true } })).plan;
    const tracked = new Map(
      existing
        .filter((s) => !s.archivedAt && s.status !== "CANCELLED")
        .map((s) => [normalizeToolName(s.name), s]),
    );
    const priceChanges: ScanSummary["priceChanges"] = [];
    for (const d of grouped) {
      const sub = tracked.get(normalizeToolName(d.serviceName));
      if (!sub) continue;
      const result = await checkReceiptPrice(
        orgId,
        plan,
        { id: sub.id, name: sub.name, amount: Number(sub.amount), currency: sub.currency, billingCycle: sub.billingCycle },
        {
          amount: d.amount,
          currency: d.currency,
          billingCycle: d.billingCycle,
          detectedAt: d.emailDate,
          confidence: d.confidence,
        },
      );
      if (result.direction) priceChanges.push({ name: sub.name, direction: result.direction });
    }

    await db.emailConnection.update({
      where: { id: conn.id },
      data: {
        scanStatus: "COMPLETED",
        lastScanAt: new Date(),
        subscriptionsFound: { increment: imported.length },
      },
    });
    const summary: ScanSummary = {
      scanned: emails.length,
      detected: grouped.length,
      imported,
      alreadyTracked: grouped.filter((d) => !freshNames.has(d.serviceName)).map((d) => d.serviceName),
      priceChanges,
      detector,
      ruleFallbacks,
    };
    await audit(orgId, actorId, "scanner.completed", "emailConnection", conn.id, {
      scanned: summary.scanned,
      imported: imported.length,
      detector,
    });
    if (imported.length) {
      const names = imported.map((i) => i.name);
      await db.alert.create({
        data: {
          organizationId: orgId,
          type: "NEW_SUBSCRIPTION_FOUND",
          severity: "INFO",
          title: `The scanner found ${imported.length} new subscription${imported.length === 1 ? "" : "s"}`,
          message: `${names.slice(0, 4).join(", ")}${names.length > 4 ? ` and ${names.length - 4} more` : ""}. Confirm the ones that are yours.`,
          copyKey: "scanFound",
          copyParams: { count: imported.length, names: list(names) } as Prisma.InputJsonValue,
          dedupeKey: `scan:${conn.id}:${Date.now()}`,
          scheduledFor: new Date(),
        },
      });
    }
    return summary;
  } catch (err) {
    await db.emailConnection.update({ where: { id: conn.id }, data: { scanStatus: "FAILED" } });
    throw err;
  }
}
