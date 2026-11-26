import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/lib/db";
import { isCountedAt, round2, toMonthly } from "@/server/services/spend";
import { listOrgSubscriptions } from "@/server/services/subscriptions";
import { money } from "@/server/alerts/copy";
import { budgetProgress, periodOf, type BudgetProgress } from "./rules";

/** Every budget of the workspace with where it stands right now. */
export async function budgetStatuses(organizationId: string, now: Date = new Date()) {
  const budgets = await db.budget.findMany({
    where: { organizationId },
    include: { department: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (!budgets.length) return [];

  // The widest period is the year: load its expenses once.
  const year = periodOf("YEARLY", now);
  const [expenses, subs] = await Promise.all([
    db.expense.findMany({
      where: { organizationId, deletedAt: null, expenseDate: { gte: year.start, lt: year.end } },
      select: { amount: true, currency: true, expenseDate: true, status: true, category: true, departmentId: true },
    }),
    budgets.some((b) => b.scope === "ALL" || b.scope === "SUBSCRIPTIONS") ? listOrgSubscriptions(organizationId) : [],
  ]);
  const rows = expenses.map((e) => ({ ...e, amount: Number(e.amount) }));
  // Subscriptions' monthly run-rate per currency.
  const runRate = new Map<string, number>();
  for (const s of subs) {
    if (!isCountedAt(s, now)) continue;
    runRate.set(s.currency, round2((runRate.get(s.currency) ?? 0) + toMonthly(s.amount, s.billingCycle)));
  }

  return budgets.map((b) => {
    const like = { ...b, amount: Number(b.amount) };
    return {
      budget: { ...like, departmentName: b.department?.name ?? null },
      progress: budgetProgress(like, rows, runRate.get(b.currency) ?? 0, now),
    };
  });
}

export type BudgetStatus = Awaited<ReturnType<typeof budgetStatuses>>[number];

const levelKey = (budgetId: string, p: BudgetProgress, level: "warn" | "over") => `budget:${budgetId}:${p.period.key}:${level}`;

/**
 * Brings budget alerts in line with spending: one alert when a budget passes
 * its warning threshold, one when it goes over, per period. When spending
 * drops back (an expense deleted, a budget raised) the alert is resolved by
 * "system"; alerts from a finished period are resolved too.
 */
export async function syncBudgetAlerts(organizationId: string, now: Date = new Date()) {
  const statuses = await budgetStatuses(organizationId, now);
  const wanted = new Map<string, { status: BudgetStatus; level: "warn" | "over" }>();
  for (const s of statuses) {
    if (s.progress.level === "over") wanted.set(levelKey(s.budget.id, s.progress, "over"), { status: s, level: "over" });
    else if (s.progress.level === "warning") wanted.set(levelKey(s.budget.id, s.progress, "warn"), { status: s, level: "warn" });
  }

  const existing = await db.alert.findMany({
    where: { organizationId, type: { in: ["BUDGET_WARNING", "BUDGET_EXCEEDED"] } },
    select: { id: true, dedupeKey: true, status: true, dismissedBy: true, sentAt: true },
  });
  const byKey = new Map(existing.map((a) => [a.dedupeKey, a]));

  for (const [key, { status: s, level }] of wanted) {
    const row = byKey.get(key);
    if (row) {
      // Back after the system had resolved it: reopen.
      if (row.status === "DISMISSED" && row.dismissedBy === "system") {
        await db.alert.update({
          where: { id: row.id },
          data: { status: row.sentAt ? "SENT" : "PENDING", dismissedAt: null, dismissedBy: null },
        });
      }
      continue;
    }
    const params = {
      name: s.budget.name,
      warnAt: s.budget.warnAt,
      period: s.budget.period,
      spent: money(s.progress.spent, s.budget.currency, false),
      amount: money(s.budget.amount, s.budget.currency, false),
      over: money(Math.max(0, -s.progress.remaining), s.budget.currency, false),
    };
    const english =
      level === "over"
        ? { title: `${s.budget.name} is over budget`, message: `${s.progress.spent} spent against ${s.budget.amount}.` }
        : { title: `${s.budget.name}: past ${s.budget.warnAt}% of its budget`, message: `${s.progress.spent} of ${s.budget.amount} spent.` };
    await db.alert.create({
      data: {
        organizationId,
        type: level === "over" ? "BUDGET_EXCEEDED" : "BUDGET_WARNING",
        severity: level === "over" ? "CRITICAL" : "WARNING",
        ...english,
        copyKey: level === "over" ? "budgetExceeded" : "budgetWarning",
        copyParams: params as Prisma.InputJsonValue,
        dedupeKey: key,
        scheduledFor: now,
      },
    });
  }

  // Resolved: condition gone, superseded (warning → over), budget deleted, or period over.
  const stale = existing.filter(
    (a) => (a.status === "PENDING" || a.status === "SENT") && a.dedupeKey && !wanted.has(a.dedupeKey),
  );
  if (stale.length) {
    await db.alert.updateMany({
      where: { id: { in: stale.map((a) => a.id) } },
      data: { status: "DISMISSED", dismissedAt: now, dismissedBy: "system" },
    });
  }
  return { open: wanted.size, resolved: stale.length };
}
