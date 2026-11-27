import "server-only";
import { db } from "@/server/lib/db";
import { buildCalendar, summarize } from "./rules";

/** Everything that falls between `from` (included) and `to` (excluded) for one workspace. */
export async function loadCalendar(organizationId: string, from: Date, to: Date, now: Date = new Date()) {
  const [subRows, contractRows, expenseRows] = await Promise.all([
    db.saasSubscription.findMany({
      where: { organizationId, archivedAt: null, nextRenewalDate: { not: null } },
      select: { id: true, name: true, amount: true, currency: true, billingCycle: true, status: true, createdAt: true, cancelledAt: true, archivedAt: true, nextRenewalDate: true },
    }),
    db.contract.findMany({
      where: { organizationId },
      select: {
        id: true,
        title: true,
        currency: true,
        supplierId: true,
        startDate: true,
        endDate: true,
        autoRenew: true,
        renewalMonths: true,
        noticeDays: true,
        cancelledAt: true,
        amount: true,
        billing: true,
      },
    }),
    db.expense.findMany({
      where: {
        organizationId,
        deletedAt: null,
        status: { in: ["PLANNED", "INVOICED", "PARTIALLY_PAID"] },
        // Due on its due date; without one, on the day it is dated.
        OR: [{ dueDate: { gte: from, lt: to } }, { dueDate: null, expenseDate: { gte: from, lt: to } }],
      },
      select: { id: true, description: true, amount: true, currency: true, expenseDate: true, dueDate: true, status: true },
    }),
  ]);

  const events = buildCalendar({
    now,
    from,
    to,
    subscriptions: subRows.map((s) => ({ ...s, amount: Number(s.amount) })),
    contracts: contractRows.map((c) => ({ ...c, amount: c.amount === null ? null : Number(c.amount) })),
    expenses: expenseRows.map((e) => ({ ...e, amount: Number(e.amount) })),
  });
  return { events, summary: summarize(events, now) };
}
