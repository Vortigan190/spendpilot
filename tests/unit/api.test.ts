import { describe, expect, it } from "vitest";
import {
  allows,
  apiExpenseInput,
  bearerKey,
  dayParam,
  describeIssues,
  enumParam,
  expenseOut,
  hashKey,
  isApiError,
  newApiKey,
  nextWindow,
  page,
  pageParams,
  RATE_LIMIT,
} from "@/server/api/v1";

const q = (s: string) => new URLSearchParams(s);

describe("API keys", () => {
  it("makes keys that are shown once and stored only as a hash", () => {
    const a = newApiKey();
    const b = newApiKey();
    expect(a.key).toMatch(/^sp_[A-Za-z0-9_-]{43}$/);
    expect(a.key).not.toBe(b.key);
    expect(a.prefix).toBe(a.key.slice(0, 11));
    expect(a.hash).toBe(hashKey(a.key));
    expect(a.hash).toHaveLength(64);
    expect(a.hash).not.toContain(a.key.slice(3));
  });

  it("reads the key from a Bearer header and nothing else", () => {
    const { key } = newApiKey();
    expect(bearerKey(`Bearer ${key}`)).toBe(key);
    expect(bearerKey(`bearer ${key}`)).toBe(key);
    expect(bearerKey(null)).toBeNull();
    expect(bearerKey("Bearer abc")).toBeNull();
    expect(bearerKey(`Basic ${key}`)).toBeNull();
    expect(bearerKey(`Bearer ${key} extra`)).toBeNull();
  });

  it("lets a write key read, and a read key only read", () => {
    expect(allows("read", "read")).toBe(true);
    expect(allows("read", "write")).toBe(false);
    expect(allows("write", "read")).toBe(true);
    expect(allows("write", "write")).toBe(true);
  });
});

describe("rate limit", () => {
  const t0 = new Date("2026-11-27T10:00:00Z");
  const at = (s: number) => new Date(t0.getTime() + s * 1000);

  it("starts a window on the first request", () => {
    expect(nextWindow({ windowStart: null, windowCount: 0 }, t0)).toMatchObject({ windowCount: 1, allowed: true, remaining: RATE_LIMIT - 1 });
  });

  it("refuses past the limit within the minute and says when to retry", () => {
    const full = nextWindow({ windowStart: t0, windowCount: RATE_LIMIT }, at(45));
    expect(full).toMatchObject({ allowed: false, remaining: 0, retryAfter: 15 });
  });

  it("starts over after a minute", () => {
    expect(nextWindow({ windowStart: t0, windowCount: RATE_LIMIT }, at(60))).toMatchObject({ windowCount: 1, allowed: true });
  });
});

describe("query parameters", () => {
  it("pages by 50, at most 100, with a cursor from the previous page", () => {
    expect(pageParams(q(""))).toEqual({ limit: 50, cursor: null });
    expect(pageParams(q("limit=100&cursor=cmwv4n9uu00192giwelhya2t1"))).toEqual({ limit: 100, cursor: "cmwv4n9uu00192giwelhya2t1" });
    for (const bad of ["limit=0", "limit=101", "limit=abc", "limit=2.5", "cursor=../x"]) expect(isApiError(pageParams(q(bad))), bad).toBe(true);
  });

  it("reads dates as calendar days and refuses anything else", () => {
    expect(dayParam(q("from=2026-11-01"), "from")).toEqual(new Date("2026-11-01T00:00:00Z"));
    expect(dayParam(q(""), "from")).toBeNull();
    expect(dayParam(q("from=01/11/2026"), "from")).toMatchObject({ status: 400, code: "invalid_from" });
    expect(isApiError(dayParam(q("from=2026-13-01"), "from"))).toBe(true);
  });

  it("accepts only the listed values for a filter", () => {
    expect(enumParam(q("status=PAID"), "status", ["PAID", "PLANNED"] as const)).toBe("PAID");
    expect(enumParam(q("status=paid"), "status", ["PAID", "PLANNED"] as const)).toMatchObject({ code: "invalid_status" });
  });

  it("gives the next cursor only when there is more", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(page(rows, 2)).toEqual({ data: [{ id: "a" }, { id: "b" }], nextCursor: "b" });
    expect(page(rows, 3)).toEqual({ data: rows, nextCursor: null });
  });
});

describe("adding an expense", () => {
  it("needs only description, amount and date", () => {
    const r = apiExpenseInput.safeParse({ description: "Pranzo", amount: 45.5, expenseDate: "2026-11-27" });
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ category: "OTHER", type: "ONE_TIME", status: "PAID", currency: "EUR", expenseDate: new Date("2026-11-27T00:00:00Z") });
  });

  it("refuses unknown fields, so a typo isn't silently dropped", () => {
    const r = apiExpenseInput.safeParse({ description: "Pranzo", amount: 45.5, date: "2026-11-27" });
    expect(r.success).toBe(false);
    expect(describeIssues(r.error!)).toMatch(/expenseDate|date/);
  });

  it("applies the app's rules: VAT within the amount, known categories", () => {
    expect(apiExpenseInput.safeParse({ description: "x", amount: 10, vatAmount: 12, expenseDate: "2026-11-27" }).success).toBe(false);
    expect(apiExpenseInput.safeParse({ description: "x", amount: 10, expenseDate: "2026-11-27", category: "FOOD" }).success).toBe(false);
    expect(apiExpenseInput.safeParse({ description: "x", amount: -1, expenseDate: "2026-11-27" }).success).toBe(false);
  });

  it("writes dates back as days, not instants", () => {
    const out = expenseOut({
      id: "e1",
      description: "Pranzo",
      amount: 45.5,
      vatAmount: null,
      currency: "EUR",
      expenseDate: new Date("2026-11-27T00:00:00Z"),
      dueDate: null,
      paidAt: new Date("2026-11-27T00:00:00Z"),
      status: "PAID",
      category: "MEALS",
      type: "ONE_TIME",
      paymentMethod: null,
      invoiceNumber: null,
      employeeName: null,
      notes: null,
      supplier: { id: "s1", name: "Trattoria" },
      department: null,
      createdAt: new Date("2026-11-27T10:00:00Z"),
    });
    expect(out).toMatchObject({ expenseDate: "2026-11-27", paidAt: "2026-11-27", dueDate: null, supplier: { id: "s1", name: "Trattoria" }, createdAt: "2026-11-27T10:00:00.000Z" });
  });
});
