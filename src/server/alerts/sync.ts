import type { Prisma } from "@/generated/prisma/client";
import "server-only";
import { syncBudgetAlerts } from "@/server/budgets/status";
import { syncContractAlerts } from "@/server/contracts/alerts";
import { planMissingInvoices } from "@/server/invoices/missing";
import { hasFeature } from "@/lib/plans";
import { db } from "@/server/lib/db";
import { startOfDay } from "@/server/services/spend";
import { audit, listOrgSubscriptions } from "@/server/services/subscriptions";
import { CONDITION_KINDS, nextRenewalAfter, planAlerts } from "./plan";

// Brings the Alert table in line with the subscriptions: rolls past renewal
// dates forward, creates alerts for new conditions, and resolves ("system")
// the ones whose condition went away. Safe to run any number of times.

const OPEN = ["PENDING", "SENT"] as const;

async function rollRenewals(orgId: string, now: Date) {
  const due = await db.saasSubscription.findMany({
    where: {
      organizationId: orgId,
      archivedAt: null,
      status: { in: ["ACTIVE", "TRIAL", "PAST_DUE"] },
      nextRenewalDate: { lt: startOfDay(now) },
    },
    select: { id: true, nextRenewalDate: true, billingCycle: true },
  });
  let rolled = 0;
  for (const s of due) {
    const next = nextRenewalAfter(s.nextRenewalDate!, s.billingCycle, now);
    if (!next) continue;
    await db.saasSubscription.update({
      where: { id: s.id },
      data: { nextRenewalDate: next, lastPaymentDate: s.nextRenewalDate },
    });
    await audit(orgId, null, "subscription.renewed", "subscription", s.id, {
      from: s.nextRenewalDate!.toISOString(),
      to: next.toISOString(),
    });
    rolled += 1;
  }
  return rolled;
}

async function runSync(orgId: string, now: Date) {
  const rolled = await rollRenewals(orgId, now);
  const subs = await listOrgSubscriptions(orgId);
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { plan: true } });
  // Missing invoices only where invoices are kept (Pro and up); on other plans the alerts resolve.
  const invoices = org && hasFeature(org.plan, "invoiceStorage")
    ? await db.invoice.findMany({
        // All of them: an old invoice says this tool's invoices are kept here.
        where: { organizationId: orgId, subscriptionId: { not: null } },
        select: { subscriptionId: true, invoiceDate: true, createdAt: true },
      })
    : null;
  const plan = [...planAlerts(subs, now), ...(invoices ? planMissingInvoices(subs, invoices, now) : [])];
  const planned = new Set(plan.map((p) => p.dedupeKey));

  const existing = await db.alert.findMany({
    where: { organizationId: orgId, dedupeKey: { not: null } },
    select: { id: true, dedupeKey: true, status: true, dismissedBy: true, sentAt: true, type: true, copyKey: true },
  });
  const byKey = new Map(existing.map((a) => [a.dedupeKey!, a]));

  const fresh = plan.filter((p) => !byKey.has(p.dedupeKey));
  if (fresh.length) {
    await db.alert.createMany({
      data: fresh.map((p) => ({
        organizationId: orgId,
        subscriptionId: p.subscriptionId,
        type: p.type,
        severity: p.severity,
        title: p.title,
        message: p.message,
        copyKey: p.copy.key,
        copyParams: p.copy.params as Prisma.InputJsonValue,
        dedupeKey: p.dedupeKey,
        scheduledFor: now,
      })),
    });
  }

  // Alerts made before the key existed: give them one, so they show in the reader's language.
  for (const p of plan) {
    const row = byKey.get(p.dedupeKey);
    if (row && !row.copyKey) {
      await db.alert.update({
        where: { id: row.id },
        data: { copyKey: p.copy.key, copyParams: p.copy.params as Prisma.InputJsonValue },
      });
    }
  }

  // Condition is back after the system had resolved it: reopen.
  const reopen = existing.filter(
    (a) => planned.has(a.dedupeKey!) && a.status === "DISMISSED" && a.dismissedBy === "system",
  );
  for (const a of reopen) {
    await db.alert.update({
      where: { id: a.id },
      data: { status: a.sentAt ? "SENT" : "PENDING", dismissedAt: null, dismissedBy: null },
    });
  }

  // Condition is gone (renewed, owner assigned, duplicate cancelled…): resolve.
  const pendingReview = subs.filter((s) => s.status === "PENDING_REVIEW").length;
  const stale = existing.filter(
    (a) =>
      (OPEN as readonly string[]).includes(a.status) &&
      ((CONDITION_KINDS as string[]).includes(a.type) ? !planned.has(a.dedupeKey!) : a.type === "NEW_SUBSCRIPTION_FOUND" && pendingReview === 0),
  );
  if (stale.length) {
    await db.alert.updateMany({
      where: { id: { in: stale.map((a) => a.id) } },
      data: { status: "DISMISSED", dismissedAt: now, dismissedBy: "system" },
    });
  }

  const budgets = await syncBudgetAlerts(orgId, now);
  const contracts = await syncContractAlerts(orgId, now);
  return { rolled, created: fresh.length, reopened: reopen.length, resolved: stale.length, budgets, contracts };
}

// Concurrent requests for the same org (layout + page on one navigation)
// share one run instead of racing to create the same alerts.
const inFlight = new Map<string, Promise<Awaited<ReturnType<typeof runSync>>>>();
const lastRun = new Map<string, number>();
const MIN_INTERVAL_MS = 30_000;

export async function syncAlerts(orgId: string, opts: { force?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const running = inFlight.get(orgId);
  if (running) return running;
  if (!opts.force && Date.now() - (lastRun.get(orgId) ?? 0) < MIN_INTERVAL_MS) return null;

  const job = runSync(orgId, now).finally(() => {
    inFlight.delete(orgId);
    lastRun.set(orgId, Date.now());
  });
  inFlight.set(orgId, job);
  return job;
}
