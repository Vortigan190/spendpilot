// The public API's pure parts: keys, the rate limit, query parameters and
// what each record looks like on the wire. No database, so all of it is tested.
// The API speaks English and camelCase; dates are "YYYY-MM-DD", instants ISO 8601.
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { BudgetProgress } from "@/server/budgets/rules";
import type { ContractTerm } from "@/server/contracts/rules";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES } from "@/server/expenses/rules";
import { expenseFields, vatFits } from "@/server/expenses/input";
import type { SubscriptionDTO } from "@/types";

export const API_SCOPES = ["read", "write"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
/** Requests per key per minute. */
export const RATE_LIMIT = 120;
/** Active keys per workspace. */
export const MAX_KEYS = 10;
export const PAGE_DEFAULT = 50;
export const PAGE_MAX = 100;
/** A POST body larger than this is refused before it is read. */
export const MAX_BODY_BYTES = 64 * 1024;

// ---------- keys ----------

const KEY = /^sp_[A-Za-z0-9_-]{43}$/;

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** A new key: shown once; only the hash and the first characters are stored. */
export function newApiKey() {
  const key = `sp_${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, 11), hash: hashKey(key) };
}

/** The key from "Authorization: Bearer sp_…", or null when there is none that could be one. */
export function bearerKey(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return m && KEY.test(m[1]) ? m[1] : null;
}

/** A write key can also read. */
export const allows = (scope: string, needed: ApiScope) => needed === "read" || scope === "write";

// ---------- rate limit ----------

/** A fixed one-minute window per key: a new window starts the count over. */
export function nextWindow(state: { windowStart: Date | null; windowCount: number }, now: Date, limit = RATE_LIMIT) {
  const fresh = !state.windowStart || now.getTime() - state.windowStart.getTime() >= 60_000;
  const windowStart = fresh ? now : state.windowStart!;
  const windowCount = fresh ? 1 : state.windowCount + 1;
  return {
    windowStart,
    windowCount,
    allowed: windowCount <= limit,
    remaining: Math.max(0, limit - windowCount),
    retryAfter: Math.max(1, Math.ceil((windowStart.getTime() + 60_000 - now.getTime()) / 1000)),
  };
}

// ---------- errors and query parameters ----------

export interface ApiError {
  status: number;
  code: string;
  message: string;
}
export const apiError = (status: number, code: string, message: string): ApiError => ({ status, code, message });
export const isApiError = (v: unknown): v is ApiError => !!v && typeof v === "object" && "code" in v && "status" in v;

const CUID = /^[a-z0-9]{20,40}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function pageParams(params: URLSearchParams): { limit: number; cursor: string | null } | ApiError {
  const raw = params.get("limit");
  const limit = raw === null ? PAGE_DEFAULT : Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_MAX) return apiError(400, "invalid_limit", `limit must be a whole number from 1 to ${PAGE_MAX}.`);
  const cursor = params.get("cursor");
  if (cursor !== null && !CUID.test(cursor)) return apiError(400, "invalid_cursor", "cursor must be the nextCursor of a previous page.");
  return { limit, cursor };
}

/** "from" / "to" as calendar days (UTC midnight); absent = null. */
export function dayParam(params: URLSearchParams, name: string): Date | null | ApiError {
  const v = params.get(name);
  if (v === null) return null;
  const d = new Date(`${v}T00:00:00Z`);
  if (!DAY.test(v) || Number.isNaN(d.getTime())) return apiError(400, `invalid_${name}`, `${name} must be a date like 2026-11-27.`);
  return d;
}

export function enumParam<T extends string>(params: URLSearchParams, name: string, values: readonly T[]): T | null | ApiError {
  const v = params.get(name);
  if (v === null) return null;
  return (values as readonly string[]).includes(v) ? (v as T) : apiError(400, `invalid_${name}`, `${name} must be one of ${values.join(", ")}.`);
}

/** One more row than the page was asked for means there is a next page. */
export function page<T extends { id: string }>(rows: T[], limit: number) {
  const more = rows.length > limit;
  const data = more ? rows.slice(0, limit) : rows;
  return { data, nextCursor: more ? data[data.length - 1].id : null };
}

// ---------- writing ----------

/** POST /expenses: the app's own rules, with defaults so a minimal call works. */
export const apiExpenseInput = expenseFields
  .extend({
    category: expenseFields.shape.category.default("OTHER"),
    type: expenseFields.shape.type.default("ONE_TIME"),
    status: expenseFields.shape.status.default("PAID"),
    currency: expenseFields.shape.currency.default("EUR"),
  })
  .strict()
  .refine(vatFits, { path: ["vatAmount"], message: "vatAmount can't be more than amount" });

/** Zod's complaints as one readable line: "amount: Too small; expenseDate: Invalid input". */
export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
    .join("; ");
}

// ---------- records on the wire ----------

const ymd = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const ref = (r: { id: string; name: string } | null | undefined) => (r ? { id: r.id, name: r.name } : null);

export function subscriptionOut(s: SubscriptionDTO) {
  return {
    id: s.id,
    name: s.name,
    vendor: s.vendor,
    website: s.website,
    amount: s.amount,
    currency: s.currency,
    billingCycle: s.billingCycle,
    monthlyCost: s.monthlyCost,
    nextRenewalDate: ymd(s.nextRenewalDate),
    status: s.status,
    category: s.categoryName,
    owner: s.ownerName,
    seats: s.seats,
    seatsUsed: s.seatsUsed,
    cancelledAt: s.cancelledAt?.toISOString() ?? null,
    archived: !!s.archivedAt,
    createdAt: s.createdAt.toISOString(),
  };
}

export interface ExpenseRow {
  id: string;
  description: string;
  amount: number;
  vatAmount: number | null;
  currency: string;
  expenseDate: Date;
  dueDate: Date | null;
  paidAt: Date | null;
  status: string;
  category: string;
  type: string;
  paymentMethod: string | null;
  invoiceNumber: string | null;
  employeeName: string | null;
  notes: string | null;
  supplier: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  createdAt: Date;
}

export function expenseOut(e: ExpenseRow) {
  return {
    id: e.id,
    description: e.description,
    amount: e.amount,
    vatAmount: e.vatAmount,
    currency: e.currency,
    expenseDate: ymd(e.expenseDate),
    dueDate: ymd(e.dueDate),
    paidAt: ymd(e.paidAt),
    status: e.status,
    category: e.category,
    type: e.type,
    paymentMethod: e.paymentMethod,
    invoiceNumber: e.invoiceNumber,
    employeeName: e.employeeName,
    notes: e.notes,
    supplier: ref(e.supplier),
    department: ref(e.department),
    createdAt: e.createdAt.toISOString(),
  };
}

export function supplierOut(s: {
  id: string;
  name: string;
  legalName: string | null;
  vatNumber: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  country: string | null;
  defaultCategory: string | null;
  archivedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: s.id,
    name: s.name,
    legalName: s.legalName,
    vatNumber: s.vatNumber,
    email: s.email,
    phone: s.phone,
    website: s.website,
    country: s.country,
    defaultCategory: s.defaultCategory,
    archived: !!s.archivedAt,
    createdAt: s.createdAt.toISOString(),
  };
}

export function contractOut(
  c: {
    id: string;
    title: string;
    reference: string | null;
    category: string;
    amount: number | null;
    currency: string;
    billing: string;
    startDate: Date;
    endDate: Date | null;
    autoRenew: boolean;
    renewalMonths: number;
    noticeDays: number;
    cancelledAt: Date | null;
    supplier: { id: string; name: string } | null;
    createdAt: Date;
  },
  term: ContractTerm,
) {
  return {
    id: c.id,
    title: c.title,
    reference: c.reference,
    category: c.category,
    supplier: ref(c.supplier),
    amount: c.amount,
    currency: c.currency,
    billing: c.billing,
    startDate: ymd(c.startDate),
    endDate: ymd(c.endDate),
    autoRenew: c.autoRenew,
    renewalMonths: c.renewalMonths,
    noticeDays: c.noticeDays,
    noticeGiven: !!c.cancelledAt,
    state: term.state,
    termEnd: ymd(term.termEnd),
    noticeBy: ymd(term.noticeBy),
    createdAt: c.createdAt.toISOString(),
  };
}

export function budgetOut(
  b: { id: string; name: string; scope: string; category: string | null; departmentName: string | null; period: string; amount: number; currency: string; warnAt: number },
  p: BudgetProgress,
) {
  return {
    id: b.id,
    name: b.name,
    scope: b.scope,
    category: b.category,
    department: b.departmentName,
    period: b.period,
    periodStart: ymd(p.period.start),
    periodEnd: ymd(new Date(p.period.end.getTime() - 86_400_000)),
    amount: b.amount,
    currency: b.currency,
    warnAt: b.warnAt,
    spent: p.spent,
    committed: p.committed,
    remaining: p.remaining,
    ratio: Math.round(p.ratio * 1000) / 1000,
    level: p.level,
    willExceed: p.willExceed,
  };
}

export const EXPENSE_FILTERS = { statuses: EXPENSE_STATUSES, categories: EXPENSE_CATEGORIES } as const;
