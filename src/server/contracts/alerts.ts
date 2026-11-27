import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { date } from "@/server/alerts/copy";
import { db } from "@/server/lib/db";
import { contractAlerts } from "./rules";

/**
 * Brings contract alerts in line with the contracts: the notice deadline
 * coming up, a contract ending without renewing. Alerts whose condition went
 * away (notice given, contract edited or deleted, date passed) are resolved
 * by "system". Safe to run any number of times.
 */
export async function syncContractAlerts(organizationId: string, now: Date = new Date()) {
  const contracts = await db.contract.findMany({
    where: { organizationId },
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      autoRenew: true,
      renewalMonths: true,
      noticeDays: true,
      cancelledAt: true,
      amount: true,
      billing: true,
      supplier: { select: { name: true } },
    },
  });
  const wanted = new Map<string, { contract: (typeof contracts)[number]; alert: ReturnType<typeof contractAlerts>[number] }>();
  for (const c of contracts) {
    for (const alert of contractAlerts(c.id, { ...c, amount: c.amount === null ? null : Number(c.amount) }, now)) {
      wanted.set(alert.dedupeKey, { contract: c, alert });
    }
  }

  const existing = await db.alert.findMany({
    where: { organizationId, type: { in: ["CONTRACT_NOTICE", "CONTRACT_ENDING"] } },
    select: { id: true, dedupeKey: true, status: true, dismissedBy: true, sentAt: true },
  });
  const byKey = new Map(existing.map((a) => [a.dedupeKey, a]));

  for (const [key, { contract: c, alert: a }] of wanted) {
    const row = byKey.get(key);
    if (row) {
      if (row.status === "DISMISSED" && row.dismissedBy === "system") {
        await db.alert.update({
          where: { id: row.id },
          data: { status: row.sentAt ? "SENT" : "PENDING", dismissedAt: null, dismissedBy: null },
        });
      }
      continue;
    }
    const name = c.supplier ? `${c.title} (${c.supplier.name})` : c.title;
    const notice = a.kind === "CONTRACT_NOTICE";
    await db.alert.create({
      data: {
        organizationId,
        type: a.kind,
        severity: a.severity,
        title: notice ? `${name}: decide by ${a.date} whether to keep it` : `${name} ends on ${a.date}`,
        message: notice
          ? `It renews by itself unless notice is given by ${a.date}.`
          : "It won't renew. Replace it or let it end.",
        copyKey: notice ? "contractNotice" : "contractEnding",
        copyParams: { name, date: date(new Date(`${a.date}T00:00:00Z`)), days: a.daysLeft } as Prisma.InputJsonValue,
        dedupeKey: key,
        scheduledFor: now,
      },
    });
  }

  const stale = existing.filter((a) => (a.status === "PENDING" || a.status === "SENT") && a.dedupeKey && !wanted.has(a.dedupeKey));
  if (stale.length) {
    await db.alert.updateMany({
      where: { id: { in: stale.map((a) => a.id) } },
      data: { status: "DISMISSED", dismissedAt: now, dismissedBy: "system" },
    });
  }
  return { open: wanted.size, resolved: stale.length };
}
