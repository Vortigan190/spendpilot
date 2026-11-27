import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { addMonths } from "@/server/contracts/rules";
import { db } from "@/server/lib/db";
import { dominantCurrency, isCountedAt } from "@/server/services/spend";
import { buildMonthlyReport, periodBounds, REPORT_VERSION, reportPeriods, type MonthlyReport } from "./monthly";

const TYPE = "MONTHLY_SUMMARY" as const;

/** The first day the workspace has anything: its first expense or subscription. */
export async function firstDataDate(organizationId: string): Promise<Date | null> {
  const [expense, sub] = await Promise.all([
    db.expense.findFirst({ where: { organizationId, deletedAt: null }, orderBy: { expenseDate: "asc" }, select: { expenseDate: true } }),
    db.saasSubscription.findFirst({ where: { organizationId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  const dates = [expense?.expenseDate, sub?.createdAt].filter((d): d is Date => !!d);
  return dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
}

/** The closed months a report can be made for, newest first. */
export async function availablePeriods(organizationId: string, now: Date = new Date()) {
  return reportPeriods(await firstDataDate(organizationId), now);
}

/** Reads everything one month's report needs and builds it. */
export async function buildReport(organizationId: string, period: string, now: Date = new Date()): Promise<MonthlyReport> {
  const { start, end, endInstant } = periodBounds(period);
  // Six months back for the trend and the usual month; the whole year for yearly budgets.
  const yearStart = new Date(Date.UTC(start.getUTCFullYear(), 0, 1));
  const back = addMonths(start, -6);
  const from = back < yearStart ? back : yearStart;
  const to = addMonths(end, 1);

  const [org, subRows, priceRows, expenseRows, contractRows, budgetRows, first] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true } }),
    db.saasSubscription.findMany({
      where: { organizationId },
      select: { id: true, name: true, amount: true, currency: true, billingCycle: true, status: true, createdAt: true, cancelledAt: true, archivedAt: true, nextRenewalDate: true },
    }),
    db.priceHistory.findMany({
      where: { subscription: { organizationId } },
      select: { subscriptionId: true, amount: true, currency: true, billingCycle: true, detectedAt: true },
    }),
    db.expense.findMany({
      where: { organizationId, deletedAt: null, expenseDate: { gte: from, lt: to } },
      select: {
        id: true,
        description: true,
        amount: true,
        currency: true,
        expenseDate: true,
        dueDate: true,
        status: true,
        category: true,
        departmentId: true,
        supplierId: true,
        supplier: { select: { name: true } },
        department: { select: { name: true } },
      },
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
    db.budget.findMany({ where: { organizationId }, orderBy: { createdAt: "asc" } }),
    db.expense.findFirst({
      where: { organizationId, deletedAt: null, status: { not: "CANCELLED" } },
      orderBy: { expenseDate: "asc" },
      select: { expenseDate: true },
    }),
  ]);

  const subscriptions = subRows.map((s) => ({ ...s, amount: Number(s.amount) }));
  const expenses = expenseRows.map(({ supplier, department, ...e }) => ({
    ...e,
    amount: Number(e.amount),
    supplierName: supplier?.name ?? null,
    departmentName: department?.name ?? null,
  }));
  const inMonth = expenses.filter((e) => e.expenseDate >= start && e.expenseDate < end);
  const currency = dominantCurrency([...subscriptions.filter((s) => isCountedAt(s, endInstant)), ...inMonth]);

  return buildMonthlyReport({
    period,
    now,
    orgName: org.name,
    currency,
    subscriptions,
    prices: priceRows.map((p) => ({ ...p, amount: Number(p.amount) })),
    expenses,
    contracts: contractRows.map((c) => ({ ...c, amount: c.amount === null ? null : Number(c.amount) })),
    budgets: budgetRows.map((b) => ({ ...b, amount: Number(b.amount) })),
    since: first?.expenseDate ?? null,
  });
}

const where = (organizationId: string, period: string) => ({ organizationId_type_period: { organizationId, type: TYPE, period } });

const isCurrent = (data: unknown): data is MonthlyReport =>
  !!data && typeof data === "object" && (data as { version?: unknown }).version === REPORT_VERSION;

/**
 * The stored report for a month, made now if there is none (or it was made by
 * an older version). `refresh` rebuilds it from today's data.
 */
export async function getReport(organizationId: string, period: string, opts: { refresh?: boolean; now?: Date } = {}) {
  const stored = await db.report.findUnique({ where: where(organizationId, period) });
  if (stored && !opts.refresh && isCurrent(stored.data)) return { report: stored.data, emailedAt: stored.emailedAt };
  const report = await buildReport(organizationId, period, opts.now);
  const data = report as unknown as Prisma.InputJsonValue;
  const row = await db.report.upsert({
    where: where(organizationId, period),
    create: { organizationId, type: TYPE, period, data },
    update: { data },
  });
  return { report, emailedAt: row.emailedAt };
}

export const markEmailed = (organizationId: string, period: string, at: Date) =>
  db.report.update({ where: where(organizationId, period), data: { emailedAt: at } });

/** The closed months, with the summary of the ones already made. */
export async function listReports(organizationId: string, now: Date = new Date()) {
  const periods = await availablePeriods(organizationId, now);
  const rows = periods.length
    ? await db.report.findMany({ where: { organizationId, type: TYPE, period: { in: periods } }, select: { period: true, data: true } })
    : [];
  const made = new Map(rows.filter((r) => isCurrent(r.data)).map((r) => [r.period, r.data as unknown as MonthlyReport]));
  return periods.map((period) => {
    const r = made.get(period);
    return { period, made: r ? { total: r.total, currency: r.currency, generatedAt: r.generatedAt } : null };
  });
}
