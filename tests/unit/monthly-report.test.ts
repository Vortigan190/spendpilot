import { describe, expect, it } from "vitest";
import type { ForecastContract, ForecastSub } from "@/server/forecast/rules";
import { buildMonthlyReport, isPeriod, periodBounds, reportPeriods, type ReportExpense } from "@/server/reports/monthly";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
/** The report for October, made on the morning of 1 November. */
const NOW = new Date(2026, 10, 1, 7);

const sub = (name: string, over: Partial<ForecastSub> = {}): ForecastSub => ({
  id: name,
  name,
  amount: 100,
  currency: "EUR",
  billingCycle: "MONTHLY",
  status: "ACTIVE",
  createdAt: d("2026-01-01"),
  cancelledAt: null,
  archivedAt: null,
  nextRenewalDate: d("2026-12-05"),
  ...over,
});

let n = 0;
const expense = (date: string, amount: number, over: Partial<ReportExpense> = {}): ReportExpense => ({
  id: `e${++n}`,
  description: `Spesa ${n}`,
  amount,
  currency: "EUR",
  expenseDate: d(date),
  status: "PAID",
  category: "SUPPLIES",
  departmentId: null,
  supplierId: null,
  supplierName: null,
  departmentName: null,
  dueDate: null,
  ...over,
});

const contract = (title: string, over: Partial<ForecastContract> = {}): ForecastContract => ({
  id: title,
  title,
  currency: "EUR",
  supplierId: null,
  startDate: d("2026-01-15"),
  endDate: null,
  autoRenew: false,
  renewalMonths: 12,
  noticeDays: 0,
  cancelledAt: null,
  amount: null,
  billing: "MONTHLY",
  ...over,
});

const report = buildMonthlyReport({
  period: "2026-10",
  now: NOW,
  orgName: "Acme",
  currency: "EUR",
  subscriptions: [
    sub("Slack"),
    sub("Figma", { billingCycle: "ANNUAL", amount: 600, nextRenewalDate: d("2026-11-20") }),
    sub("Notion", { amount: 50, createdAt: d("2026-10-10"), nextRenewalDate: d("2026-11-12") }),
    sub("Zoom", { amount: 30, cancelledAt: d("2026-10-20"), nextRenewalDate: d("2026-11-03") }),
    sub("GitHub", { amount: 20, currency: "USD" }),
  ],
  prices: [
    { subscriptionId: "Slack", amount: 90, currency: "EUR", billingCycle: "MONTHLY", detectedAt: d("2026-03-01") },
    { subscriptionId: "Slack", amount: 100, currency: "EUR", billingCycle: "MONTHLY", detectedAt: d("2026-10-05") },
  ],
  expenses: [
    expense("2026-09-10", 400),
    expense("2026-10-03", 200, { supplierName: "Amazon", departmentName: "Ops" }),
    expense("2026-10-15", 300, { category: "TRAVEL", supplierName: "Trenitalia" }),
    expense("2026-10-20", 100, { supplierName: "Amazon", departmentName: "Ops", status: "INVOICED", dueDate: d("2026-10-25") }),
    expense("2026-10-21", 999, { status: "CANCELLED" }),
    expense("2026-10-22", 50, { currency: "USD" }),
  ],
  contracts: [
    contract("Pulizie", { amount: 100, autoRenew: true, endDate: d("2026-12-15"), noticeDays: 30 }),
    contract("Vigilanza", { endDate: d("2026-12-20") }),
    contract("Leasing", { endDate: d("2027-03-01") }),
  ],
  budgets: [{ id: "b1", name: "Tutto", scope: "ALL", category: null, departmentId: null, period: "MONTHLY", amount: 1000, currency: "EUR", warnAt: 80 }],
  since: d("2026-09-10"),
});

describe("periods", () => {
  it("lists complete months from the first data to last month, newest first", () => {
    expect(reportPeriods(d("2026-09-10"), NOW)).toEqual(["2026-10", "2026-09"]);
    expect(reportPeriods(d("2025-01-01"), NOW, 3)).toEqual(["2026-10", "2026-09", "2026-08"]);
    expect(reportPeriods(d("2026-11-02"), NOW)).toEqual([]);
    expect(reportPeriods(null, NOW)).toEqual([]);
  });

  it("accepts only real months", () => {
    expect(isPeriod("2026-10")).toBe(true);
    expect(isPeriod("2026-13")).toBe(false);
    expect(isPeriod("2026-1")).toBe(false);
    expect(isPeriod("../x")).toBe(false);
  });

  it("knows the last day of February", () => {
    expect(periodBounds("2026-02").asOf.getDate()).toBe(28);
  });
});

describe("the monthly report", () => {
  it("adds up what the month cost, against the month before", () => {
    // Slack 100 + Notion 50 + Zoom 30; expenses 200 + 300 + 100 (the cancelled and the dollar ones left out).
    expect(report).toMatchObject({ subscriptions: 180, expenses: 600, total: 780, expenseCount: 3, previous: 530 });
    expect(report.change).toBeCloseTo(250 / 530);
    expect(report.trend).toHaveLength(6);
    expect(report.otherCurrencies).toBe(2);
  });

  it("breaks the expenses down by category and department", () => {
    expect(report.categories).toEqual(
      expect.arrayContaining([
        { category: "SUPPLIES", amount: 300, count: 2 },
        { category: "TRAVEL", amount: 300, count: 1 },
      ]),
    );
    expect(report.departments).toEqual(expect.arrayContaining([{ name: "Ops", amount: 300 }, { name: null, amount: 300 }]));
  });

  it("says where the money went, suppliers and subscriptions together", () => {
    expect(report.payees.map((p) => p.name)).toEqual(["Amazon", "Trenitalia", "Slack", "Notion", "Zoom"]);
    expect(report.payees[2]).toEqual({ name: "Slack", kind: "subscription", amount: 100 });
  });

  it("tracks the subscriptions that came, went and got dearer", () => {
    expect(report.subs).toMatchObject({
      active: 4, // Slack, Figma, Notion, GitHub; Zoom was cancelled
      monthly: 200, // 100 + 600/12 + 50, in euros
      added: ["Notion"],
      ended: ["Zoom"],
      priceUps: [{ name: "Slack", from: 90, to: 100 }],
      renewingNext: [{ name: "Figma", date: "2026-11-20", amount: 600 }],
    });
  });

  it("shows budgets as they stood on the last day", () => {
    // 600 of expenses plus a month of subscriptions at 200 = 80% of 1000.
    expect(report.budgets).toEqual([{ name: "Tutto", period: "MONTHLY", amount: 1000, spent: 800, ratio: 0.8, level: "warning", currency: "EUR" }]);
  });

  it("lists contract deadlines in the next two months", () => {
    expect(report.deadlines).toEqual([
      { title: "Pulizie", kind: "notice", date: "2026-11-15" },
      { title: "Vigilanza", kind: "ending", date: "2026-12-20" },
    ]);
  });

  it("counts what is still unpaid and overdue", () => {
    expect(report.unpaid).toEqual({ count: 1, amount: 100, overdue: 1 });
  });

  it("looks ahead to next month like the forecast page", () => {
    // Slack 100 + Figma 600 + Notion 50 + the cleaning contract 100; a usual month of 400 on top.
    expect(report.next).toEqual({ month: "2026-11", scheduled: 850, estimate: 400, total: 1250 });
  });

  it("is plain data, ready to store", () => {
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });
});
