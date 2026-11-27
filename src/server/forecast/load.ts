import "server-only";
import { periodOf } from "@/server/budgets/rules";
import { addMonths } from "@/server/contracts/rules";
import { db } from "@/server/lib/db";
import { dominantCurrency, isCountedAt, round2, toMonthly } from "@/server/services/spend";
import { budgetOutlook, buildForecast, HISTORY_MONTHS, monthRange, type Horizon } from "./rules";

const num = (v: unknown) => Number(v);

/** The forecast page: months, big payments due, and where each budget is heading. */
export async function loadForecast(organizationId: string, horizon: Horizon, now: Date = new Date()) {
  const keys = monthRange(now, HISTORY_MONTHS, horizon);
  const from = new Date(`${keys[0]}-01T00:00:00Z`);
  const horizonEnd = addMonths(new Date(`${keys[keys.length - 1]}-01T00:00:00Z`), 1);
  // Yearly budgets need the whole year's expenses, even on a 3-month view.
  const year = periodOf("YEARLY", now);
  const loadFrom = from < year.start ? from : year.start;
  const to = horizonEnd > year.end ? horizonEnd : year.end;

  const [subRows, contractRows, expenseRows, first, budgets] = await Promise.all([
    db.saasSubscription.findMany({
      where: { organizationId },
      select: { id: true, name: true, amount: true, currency: true, billingCycle: true, status: true, createdAt: true, cancelledAt: true, archivedAt: true, nextRenewalDate: true },
    }),
    db.contract.findMany({
      where: { organizationId, amount: { not: null } },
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
      where: { organizationId, deletedAt: null, expenseDate: { gte: loadFrom, lt: to } },
      select: { id: true, description: true, amount: true, currency: true, expenseDate: true, status: true, category: true, departmentId: true, supplierId: true },
    }),
    db.expense.findFirst({
      where: { organizationId, deletedAt: null, status: { not: "CANCELLED" } },
      orderBy: { expenseDate: "asc" },
      select: { expenseDate: true },
    }),
    db.budget.findMany({ where: { organizationId }, include: { department: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
  ]);

  const subscriptions = subRows.map((s) => ({ ...s, amount: num(s.amount) }));
  const contracts = contractRows.map((c) => ({ ...c, amount: c.amount === null ? null : num(c.amount) }));
  const expenses = expenseRows.map((e) => ({ ...e, amount: num(e.amount) }));
  const since = first?.expenseDate ?? null;

  // One currency, the one most rows use; the rest is counted, never converted.
  const shown = expenses.filter((e) => e.expenseDate >= from && e.expenseDate < horizonEnd);
  const currency = dominantCurrency([...subscriptions.filter((s) => isCountedAt(s, now)), ...contracts, ...shown]);
  const forecast = buildForecast({ now, horizon, currency, subscriptions, contracts, expenses: shown, since });

  // Budgets count subscriptions at their monthly run-rate, as the budgets page does.
  const runRate = new Map<string, number>();
  for (const s of subscriptions) {
    if (s.archivedAt || !isCountedAt(s, now)) continue;
    runRate.set(s.currency, round2((runRate.get(s.currency) ?? 0) + toMonthly(s.amount, s.billingCycle)));
  }
  const budgetRows = budgets.map((b) => {
    const like = { ...b, amount: num(b.amount) };
    return {
      id: b.id,
      name: b.name,
      period: b.period,
      amount: like.amount,
      currency: b.currency,
      warnAt: b.warnAt,
      departmentName: b.department?.name ?? null,
      ...budgetOutlook(like, expenses, runRate.get(b.currency) ?? 0, now, since),
    };
  });

  return { ...forecast, budgets: budgetRows };
}

export type ForecastData = Awaited<ReturnType<typeof loadForecast>>;
