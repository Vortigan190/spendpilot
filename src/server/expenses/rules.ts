// General expenses: what counts, what is overdue, the period totals. Pure, so
// the rules are unit-tested; the router and the dashboard both use them.

export const EXPENSE_CATEGORIES = [
  "RENT",
  "UTILITIES",
  "TRAVEL",
  "MEALS",
  "SUPPLIES",
  "EQUIPMENT",
  "SERVICES",
  "MARKETING",
  "INSURANCE",
  "TAXES",
  "PAYROLL",
  "OTHER",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_TYPES = ["ONE_TIME", "PURCHASE", "OPERATIONAL", "REIMBURSEMENT", "OTHER"] as const;
export type ExpenseType = (typeof EXPENSE_TYPES)[number];

export const EXPENSE_STATUSES = ["PLANNED", "INVOICED", "PARTIALLY_PAID", "PAID", "CANCELLED"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const PAYMENT_METHODS = ["BANK_TRANSFER", "CREDIT_CARD", "DEBIT_CARD", "CASH", "CHECK", "PAYPAL", "OTHER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Status as shown: an open expense past its due date is overdue. */
export type ShownStatus = ExpenseStatus | "OVERDUE";

export interface ExpenseLike {
  amount: number;
  currency: string;
  expenseDate: Date;
  dueDate: Date | null;
  status: ExpenseStatus;
  category: ExpenseCategory;
}

const OPEN: ReadonlySet<ExpenseStatus> = new Set(["PLANNED", "INVOICED", "PARTIALLY_PAID"]);

export const isOpen = (status: ExpenseStatus) => OPEN.has(status);

/** Dates are calendar days (stored as UTC midnight): compare by Y-M-D only. */
const dayKey = (d: Date) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
const localDayKey = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

export function isOverdue(e: Pick<ExpenseLike, "status" | "dueDate">, now: Date = new Date()): boolean {
  return isOpen(e.status) && !!e.dueDate && dayKey(e.dueDate) < localDayKey(now);
}

export function shownStatus(e: Pick<ExpenseLike, "status" | "dueDate">, now: Date = new Date()): ShownStatus {
  return isOverdue(e, now) ? "OVERDUE" : e.status;
}

/** "2026-11": the calendar month an expense belongs to. */
export const monthOf = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const localMonth = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface ExpenseSummary {
  /** The currency the totals are in: the one most expenses use. */
  currency: string;
  thisMonth: number;
  lastMonth: number;
  /** Still to pay (open), whatever the date. */
  toPay: number;
  overdue: { count: number; total: number };
  /** This month by category, biggest first. */
  byCategory: { category: ExpenseCategory; total: number }[];
  /** Expenses in other currencies, left out of the totals (never mixed). */
  otherCurrencies: number;
}

/** Totals for the summary cards. Cancelled expenses don't count anywhere. */
export function summarize(expenses: ExpenseLike[], now: Date = new Date(), fallbackCurrency = "EUR"): ExpenseSummary {
  const live = expenses.filter((e) => e.status !== "CANCELLED");
  const counts = new Map<string, number>();
  for (const e of live) counts.set(e.currency, (counts.get(e.currency) ?? 0) + 1);
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallbackCurrency;

  const same = live.filter((e) => e.currency === currency);
  const month = localMonth(now);
  const prev = previousMonth(month);
  const byCat = new Map<ExpenseCategory, number>();
  let thisMonth = 0;
  let lastMonth = 0;
  let toPay = 0;
  const overdue = { count: 0, total: 0 };

  for (const e of same) {
    const m = monthOf(e.expenseDate);
    if (m === month) {
      thisMonth += e.amount;
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
    } else if (m === prev) {
      lastMonth += e.amount;
    }
    if (isOpen(e.status)) toPay += e.amount;
    if (isOverdue(e, now)) {
      overdue.count += 1;
      overdue.total += e.amount;
    }
  }

  return {
    currency,
    thisMonth: round2(thisMonth),
    lastMonth: round2(lastMonth),
    toPay: round2(toPay),
    overdue: { count: overdue.count, total: round2(overdue.total) },
    byCategory: [...byCat.entries()]
      .map(([category, total]) => ({ category, total: round2(total) }))
      .sort((a, b) => b.total - a.total),
    otherCurrencies: live.length - same.length,
  };
}

/** Whether one more expense fits this month's allowance. */
export function canAddExpense(addedThisMonth: number, limit: number): boolean {
  return addedThisMonth < limit;
}

/** Marking paid: the payment date defaults to today, the status to PAID. */
export function paidFields(now: Date = new Date()) {
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  return { status: "PAID" as const, paidAt: today };
}
