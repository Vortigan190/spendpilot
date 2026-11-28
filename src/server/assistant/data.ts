import "server-only";
// What the assistant can read, one function per tool. Every query is scoped to
// the workspace passed in by the server (never one named by the model), reads
// only, and returns plain JSON the model turns into an answer.
import type { Prisma } from "@/generated/prisma/client";
import { budgetStatuses } from "@/server/budgets/status";
import type { ExpenseCategory, ExpenseStatus } from "@/server/expenses/rules";
import { db } from "@/server/lib/db";
import { isCountedAt, round2, toMonthly } from "@/server/services/spend";
import { listOrgSubscriptions } from "@/server/services/subscriptions";
import { findByName, nameKey } from "@/server/suppliers/rules";
import { breakdown, comparePeriods, parseDay, totalsByCurrency, unusualExpenses, ymd, type GroupBy, type Row } from "./analysis";

const DAY = 86_400_000;
const day = parseDay;
const OPEN: ExpenseStatus[] = ["PLANNED", "INVOICED", "PARTIALLY_PAID"];

export interface Filters {
  category?: ExpenseCategory;
  department?: string;
  supplier?: string;
  status?: ExpenseStatus;
  text?: string;
}

/** Department and supplier names as typed by the model → ids, or an error listing what exists. */
async function resolveFilters(orgId: string, f: Filters): Promise<{ where: Prisma.ExpenseWhereInput } | { error: string; available: string[] }> {
  const where: Prisma.ExpenseWhereInput = {};
  if (f.category) where.category = f.category;
  if (f.status) where.status = f.status;
  if (f.department) {
    const departments = await db.department.findMany({ where: { organizationId: orgId }, select: { id: true, name: true } });
    const d = departments.find((x) => nameKey(x.name) === nameKey(f.department!));
    if (!d) return { error: `No department called "${f.department}".`, available: departments.map((x) => x.name) };
    where.departmentId = d.id;
  }
  if (f.supplier) {
    const suppliers = await db.supplier.findMany({ where: { organizationId: orgId }, select: { id: true, name: true } });
    const s = findByName(suppliers, f.supplier) ?? suppliers.find((x) => nameKey(x.name).includes(nameKey(f.supplier!)));
    if (!s) {
      return {
        error: `No supplier called "${f.supplier}".`,
        available: suppliers.map((x) => x.name).slice(0, 60),
      };
    }
    where.supplierId = s.id;
  }
  if (f.text) {
    where.OR = [
      { description: { contains: f.text, mode: "insensitive" } },
      { notes: { contains: f.text, mode: "insensitive" } },
      { invoiceNumber: { contains: f.text, mode: "insensitive" } },
    ];
  }
  return { where };
}

async function rows(orgId: string, start: string, end: string, extra: Prisma.ExpenseWhereInput = {}, take = 5000): Promise<Row[]> {
  const found = await db.expense.findMany({
    where: {
      organizationId: orgId,
      deletedAt: null,
      expenseDate: { gte: day(start), lte: day(end) },
      ...extra,
    },
    include: { supplier: { select: { name: true } }, department: { select: { name: true } } },
    orderBy: { expenseDate: "desc" },
    take,
  });
  return found.map((e) => ({
    id: e.id,
    description: e.description,
    amount: Number(e.amount),
    currency: e.currency,
    expenseDate: e.expenseDate,
    status: e.status,
    category: e.category,
    supplierId: e.supplierId,
    supplierName: e.supplier?.name ?? null,
    departmentName: e.department?.name ?? null,
  }));
}

const notCancelled: Prisma.ExpenseWhereInput = { status: { not: "CANCELLED" } };

export async function spendingSummary(orgId: string, i: { start_date: string; end_date: string } & Filters) {
  const f = await resolveFilters(orgId, i);
  if ("error" in f) return f;
  const list = await rows(orgId, i.start_date, i.end_date, { ...notCancelled, ...f.where });
  const paid = list.filter((r) => r.status === "PAID");
  const unpaid = list.filter((r) => OPEN.includes(r.status as ExpenseStatus));
  return {
    period: { start: i.start_date, end: i.end_date },
    expenses: {
      count: list.length,
      totals: totalsByCurrency(list),
      paid: totalsByCurrency(paid),
      not_yet_paid: totalsByCurrency(unpaid),
    },
    note: "Cancelled expenses are left out. SaaS subscriptions are separate: use get_subscriptions.",
  };
}

export async function spendingBreakdown(orgId: string, i: { start_date: string; end_date: string; group_by: GroupBy } & Filters) {
  const f = await resolveFilters(orgId, i);
  if ("error" in f) return f;
  const list = await rows(orgId, i.start_date, i.end_date, { ...notCancelled, ...f.where });
  return { period: { start: i.start_date, end: i.end_date }, group_by: i.group_by, groups: breakdown(list, i.group_by).slice(0, 25) };
}

export async function compare(
  orgId: string,
  i: { period1_start: string; period1_end: string; period2_start: string; period2_end: string; group_by?: GroupBy } & Filters,
) {
  const f = await resolveFilters(orgId, i);
  if ("error" in f) return f;
  const [a, b] = await Promise.all([
    rows(orgId, i.period1_start, i.period1_end, { ...notCancelled, ...f.where }),
    rows(orgId, i.period2_start, i.period2_end, { ...notCancelled, ...f.where }),
  ]);
  return {
    period1: { start: i.period1_start, end: i.period1_end, count: a.length },
    period2: { start: i.period2_start, end: i.period2_end, count: b.length },
    ...comparePeriods(a, b, i.group_by ?? null),
  };
}

export async function searchExpenses(orgId: string, i: { start_date?: string; end_date?: string; limit?: number } & Filters) {
  const f = await resolveFilters(orgId, i);
  if ("error" in f) return f;
  const start = i.start_date ?? "2000-01-01";
  const end = i.end_date ?? "2100-01-01";
  const limit = Math.min(i.limit ?? 25, 50);
  const list = await rows(orgId, start, end, f.where, limit + 1);
  return {
    count_shown: Math.min(list.length, limit),
    more: list.length > limit,
    expenses: list.slice(0, limit).map((r) => ({
      id: r.id,
      date: ymd(r.expenseDate),
      description: r.description,
      supplier: r.supplierName,
      department: r.departmentName,
      category: r.category,
      status: r.status,
      amount: r.amount,
      currency: r.currency,
    })),
  };
}

export async function supplierSpending(orgId: string, i: { start_date: string; end_date: string; supplier?: string; limit?: number }) {
  if (i.supplier) {
    const one = await spendingSummary(orgId, { start_date: i.start_date, end_date: i.end_date, supplier: i.supplier });
    if ("error" in one) return one;
    const recent = await searchExpenses(orgId, { start_date: i.start_date, end_date: i.end_date, supplier: i.supplier, limit: 15 });
    return { supplier: i.supplier, ...one, recent: "error" in recent ? [] : recent.expenses };
  }
  const list = await rows(orgId, i.start_date, i.end_date, notCancelled);
  return {
    period: { start: i.start_date, end: i.end_date },
    top: breakdown(list, "supplier").slice(0, Math.min(i.limit ?? 10, 30)),
  };
}

export async function subscriptions(orgId: string, i: { include_inactive?: boolean }, now = new Date()) {
  const subs = await listOrgSubscriptions(orgId);
  const active = subs.filter((s) => isCountedAt(s, now));
  const shown = i.include_inactive ? subs : active;
  const runRate = new Map<string, number>();
  for (const s of active) runRate.set(s.currency, round2((runRate.get(s.currency) ?? 0) + toMonthly(s.amount, s.billingCycle)));
  return {
    active_count: active.length,
    monthly_run_rate: [...runRate.entries()].map(([currency, total]) => ({ currency, total })),
    subscriptions: shown
      .map((s) => ({
        id: s.id,
        name: s.name,
        status: s.status,
        amount: s.amount,
        currency: s.currency,
        billing_cycle: s.billingCycle,
        monthly_cost: toMonthly(s.amount, s.billingCycle),
        next_renewal: s.nextRenewalDate ? ymd(s.nextRenewalDate) : null,
        category: s.categoryName,
        owner: s.ownerName,
      }))
      .sort((a, b) => b.monthly_cost - a.monthly_cost)
      .slice(0, 60),
  };
}

export async function upcomingPayments(orgId: string, i: { days?: number }, now = new Date()) {
  const days = Math.min(Math.max(i.days ?? 30, 1), 365);
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const until = new Date(today.getTime() + days * DAY);
  const [open, subs] = await Promise.all([
    db.expense.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        status: { in: OPEN },
        OR: [{ dueDate: { lte: until } }, { dueDate: null, expenseDate: { lte: until } }],
      },
      include: { supplier: { select: { name: true } } },
      orderBy: [{ dueDate: "asc" }, { expenseDate: "asc" }],
      take: 60,
    }),
    listOrgSubscriptions(orgId),
  ]);
  const renewals = subs
    .filter((s) => isCountedAt(s, now) && s.nextRenewalDate && s.nextRenewalDate >= today && s.nextRenewalDate <= until)
    .sort((a, b) => a.nextRenewalDate!.getTime() - b.nextRenewalDate!.getTime());
  const expenses = open.map((e) => ({
    id: e.id,
    description: e.description,
    supplier: e.supplier?.name ?? null,
    status: e.status,
    due: e.dueDate ? ymd(e.dueDate) : null,
    expense_date: ymd(e.expenseDate),
    overdue: !!e.dueDate && e.dueDate < today,
    amount: Number(e.amount),
    currency: e.currency,
  }));
  return {
    window: { from: ymd(today), to: ymd(until) },
    unpaid_expenses: expenses,
    unpaid_totals: totalsByCurrency(expenses),
    overdue_count: expenses.filter((e) => e.overdue).length,
    subscription_renewals: renewals.slice(0, 40).map((s) => ({
      id: s.id,
      name: s.name,
      date: ymd(s.nextRenewalDate!),
      amount: s.amount,
      currency: s.currency,
    })),
  };
}

export async function unusual(orgId: string, i: { lookback_days?: number }, now = new Date()) {
  const lookback = Math.min(Math.max(i.lookback_days ?? 90, 7), 365);
  const yearAgo = ymd(new Date(now.getTime() - 365 * DAY));
  const list = await rows(orgId, yearAgo, ymd(new Date(now.getTime() + 366 * DAY)));
  const priceAlerts = await db.alert.findMany({
    where: { organizationId: orgId, type: "PRICE_INCREASE", createdAt: { gte: new Date(now.getTime() - lookback * DAY) } },
    select: { title: true, createdAt: true },
    take: 10,
  });
  return {
    lookback_days: lookback,
    ...unusualExpenses(list, now, lookback),
    subscription_price_increases: priceAlerts.map((a) => ({ date: ymd(a.createdAt), what: a.title })),
  };
}

export async function budgets(orgId: string, now = new Date()) {
  const statuses = await budgetStatuses(orgId, now);
  return {
    budgets: statuses.map(({ budget: b, progress: p }) => ({
      name: b.name,
      counts: b.scope === "CATEGORY" ? `category ${b.category}` : b.scope === "DEPARTMENT" ? `department ${b.departmentName}` : b.scope,
      period: b.period,
      period_key: p.period.key,
      limit: b.amount,
      currency: b.currency,
      spent: p.spent,
      from_expenses: p.fromExpenses,
      from_subscriptions: p.fromSubscriptions,
      committed_by_period_end: p.committed,
      remaining: p.remaining,
      used_pct: Math.round(p.ratio * 100),
      level: p.level,
      will_exceed: p.willExceed,
      alert_at_pct: b.warnAt,
      days_left: p.period.daysLeft,
    })),
  };
}
