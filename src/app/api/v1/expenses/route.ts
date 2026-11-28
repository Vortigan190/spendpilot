import { TRPCError } from "@trpc/server";
import type { Prisma } from "@/generated/prisma/client";
import { PLAN_LIMITS } from "@/lib/plans";
import { apiRoute } from "@/server/api/handler";
import {
  apiError,
  apiExpenseInput,
  dayParam,
  describeIssues,
  enumParam,
  EXPENSE_FILTERS,
  expenseOut,
  isApiError,
  MAX_BODY_BYTES,
  page,
  pageParams,
} from "@/server/api/v1";
import { syncBudgetAlerts } from "@/server/budgets/status";
import { toExpenseData } from "@/server/expenses/input";
import { canAddExpense } from "@/server/expenses/rules";
import { db } from "@/server/lib/db";
import { audit } from "@/server/services/subscriptions";
import { resolveSupplier } from "@/server/suppliers/resolve";

const include = { supplier: { select: { id: true, name: true } }, department: { select: { id: true, name: true } } } as const;
type Row = Prisma.ExpenseGetPayload<{ include: typeof include }>;
const out = (r: Row) => expenseOut({ ...r, amount: Number(r.amount), vatAmount: r.vatAmount === null ? null : Number(r.vatAmount) });

/** Newest date first. ?from=2026-11-01&to=2026-11-30, ?status=PAID, ?category=TRAVEL. */
export const GET = apiRoute("read", async (ctx, request) => {
  const params = new URL(request.url).searchParams;
  const p = pageParams(params);
  if (isApiError(p)) return p;
  const from = dayParam(params, "from");
  if (isApiError(from)) return from;
  const to = dayParam(params, "to");
  if (isApiError(to)) return to;
  const status = enumParam(params, "status", EXPENSE_FILTERS.statuses);
  if (isApiError(status)) return status;
  const category = enumParam(params, "category", EXPENSE_FILTERS.categories);
  if (isApiError(category)) return category;

  const rows = await db.expense.findMany({
    where: {
      organizationId: ctx.orgId,
      deletedAt: null,
      ...((from || to) && { expenseDate: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
      ...(status && { status }),
      ...(category && { category }),
    },
    include,
    orderBy: [{ expenseDate: "desc" }, { id: "desc" }],
    take: p.limit + 1,
    ...(p.cursor && { cursor: { id: p.cursor }, skip: 1 }),
  });
  const { data, nextCursor } = page(rows, p.limit);
  return { body: { data: data.map(out), nextCursor } };
});

/** Adds an expense, checked by the same rules as the app. Needs a write key. */
export const POST = apiRoute("write", async (ctx, request) => {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return apiError(413, "too_large", "The body is too large.");
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return apiError(413, "too_large", "The body is too large.");
    body = JSON.parse(text);
  } catch {
    return apiError(400, "invalid_json", "The body must be JSON.");
  }
  const parsed = apiExpenseInput.safeParse(body);
  if (!parsed.success) return apiError(400, "invalid_expense", describeIssues(parsed.error));
  const input = parsed.data;

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const limit = PLAN_LIMITS[ctx.plan].expensesPerMonth;
  if (!canAddExpense(await db.expense.count({ where: { organizationId: ctx.orgId, createdAt: { gte: monthStart } } }), limit)) {
    return apiError(403, "expense_limit", `This plan allows ${limit} new expenses a month.`);
  }
  if (input.departmentId) {
    const found = await db.department.findFirst({ where: { id: input.departmentId, organizationId: ctx.orgId }, select: { id: true } });
    if (!found) return apiError(400, "invalid_department", "No department with this id in this workspace.");
  }
  if (input.projectId) {
    const found = await db.project.findFirst({ where: { id: input.projectId, organizationId: ctx.orgId, closedAt: null }, select: { id: true } });
    if (!found) return apiError(400, "invalid_project", "No open project with this id in this workspace.");
  }
  let supplierId: string | null;
  try {
    supplierId = await resolveSupplier({ orgId: ctx.orgId, locale: "en", plan: ctx.plan }, input.supplierName);
  } catch (err) {
    if (err instanceof TRPCError) return apiError(403, "supplier_limit", err.message);
    throw err;
  }

  const row = await db.expense.create({ data: { ...toExpenseData(input, supplierId), organizationId: ctx.orgId, createdById: null }, include });
  await audit(
    ctx.orgId,
    null,
    "expense.created",
    "expense",
    row.id,
    { description: row.description, amount: Number(row.amount), currency: row.currency, via: "api", key: ctx.key.name },
    `API · ${ctx.key.name}`,
  );
  await syncBudgetAlerts(ctx.orgId);
  return { status: 201, body: { data: out(row) } };
});
