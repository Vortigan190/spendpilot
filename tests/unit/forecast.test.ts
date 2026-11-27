import { describe, expect, it } from "vitest";
import {
  budgetOutlook,
  buildForecast,
  contractCharges,
  contractStops,
  median,
  monthRange,
  subscriptionCharges,
  typicalMonth,
  type ForecastContract,
  type ForecastExpense,
  type ForecastSub,
} from "@/server/forecast/rules";

/** 27 Nov 2026, midday local time. */
const NOW = new Date(2026, 10, 27, 12);
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const days = (charges: { date: Date }[]) => charges.map((c) => c.date.toISOString().slice(0, 10));

const sub = (over: Partial<ForecastSub> = {}): ForecastSub => ({
  id: "s1",
  name: "Slack",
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

const contract = (over: Partial<ForecastContract> = {}): ForecastContract => ({
  id: "c1",
  title: "Pulizie",
  currency: "EUR",
  supplierId: null,
  startDate: d("2026-01-10"),
  endDate: null,
  autoRenew: false,
  renewalMonths: 12,
  noticeDays: 0,
  cancelledAt: null,
  amount: 200,
  billing: "MONTHLY",
  ...over,
});

let n = 0;
const expense = (date: string, amount: number, over: Partial<ForecastExpense> = {}): ForecastExpense => ({
  id: `e${++n}`,
  description: `Spesa ${n}`,
  amount,
  currency: "EUR",
  expenseDate: d(date),
  status: "PAID",
  category: "SUPPLIES",
  departmentId: null,
  supplierId: null,
  ...over,
});

describe("months and medians", () => {
  it("lists months around today", () => {
    expect(monthRange(NOW, 2, 3)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("takes the middle value", () => {
    expect(median([1, 3, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});

describe("subscription charges", () => {
  const range = [d("2026-05-01"), d("2027-03-01")] as const;

  it("charges a monthly subscription on its renewal day, back and forward", () => {
    const out = subscriptionCharges(sub(), ...range);
    expect(out).toHaveLength(10);
    expect(days(out).slice(0, 2)).toEqual(["2026-05-05", "2026-06-05"]);
    expect(days(out).at(-1)).toBe("2027-02-05");
  });

  it("charges a yearly one once, in its month", () => {
    expect(days(subscriptionCharges(sub({ billingCycle: "ANNUAL", amount: 1200, nextRenewalDate: d("2027-01-15") }), ...range))).toEqual(["2027-01-15"]);
  });

  it("keeps the 31st: January 31 renews February 28, then March 31", () => {
    const out = subscriptionCharges(sub({ nextRenewalDate: d("2027-01-31") }), d("2027-01-01"), d("2027-04-01"));
    expect(days(out)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });

  it("stops when cancelled and starts when it was added", () => {
    expect(days(subscriptionCharges(sub({ cancelledAt: d("2027-01-10") }), ...range)).at(-1)).toBe("2027-01-05");
    expect(days(subscriptionCharges(sub({ createdAt: d("2026-09-01") }), ...range))[0]).toBe("2026-09-05");
  });

  it("never charges a paused one", () => {
    expect(subscriptionCharges(sub({ status: "PAUSED" }), ...range)).toEqual([]);
  });

  it("charges usage-based ones their monthly estimate on the 1st", () => {
    const out = subscriptionCharges(sub({ billingCycle: "USAGE_BASED", amount: 50, nextRenewalDate: null }), d("2026-11-01"), d("2027-01-01"));
    expect(out.map((c) => [c.date.toISOString().slice(0, 10), c.amount])).toEqual([["2026-11-01", 50], ["2026-12-01", 50]]);
  });

  it("charges a one-time purchase once", () => {
    expect(subscriptionCharges(sub({ billingCycle: "ONE_TIME", nextRenewalDate: d("2026-12-20") }), ...range)).toHaveLength(1);
  });
});

describe("contracts", () => {
  it("knows when a contract stops", () => {
    expect(contractStops(contract())).toBeNull();
    expect(contractStops(contract({ cancelledAt: d("2026-11-01"), noticeDays: 30 }))?.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(contractStops(contract({ endDate: d("2026-12-31") }))?.toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(contractStops(contract({ endDate: d("2026-06-30"), autoRenew: true }))).toBeNull();
    // Notice in November: it runs to the end of the term that started in July.
    expect(contractStops(contract({ endDate: d("2026-06-30"), autoRenew: true, cancelledAt: d("2026-11-10") }))?.toISOString().slice(0, 10)).toBe("2027-06-30");
  });

  it("charges once per billing period, not after it stops", () => {
    expect(days(contractCharges(contract({ startDate: d("2026-01-15"), endDate: d("2027-01-14") }), d("2026-11-27"), d("2027-06-01")))).toEqual(["2026-12-15"]);
    expect(days(contractCharges(contract({ billing: "QUARTERLY", startDate: d("2026-02-01") }), d("2026-11-27"), d("2027-06-01")))).toEqual(["2027-02-01", "2027-05-01"]);
  });

  it("charges a one-off contract once and one with no price never", () => {
    expect(days(contractCharges(contract({ billing: "ONE_OFF", startDate: d("2026-12-10") }), d("2026-11-27"), d("2027-06-01")))).toEqual(["2026-12-10"]);
    expect(contractCharges(contract({ amount: null }), d("2026-11-27"), d("2027-06-01"))).toEqual([]);
  });
});

describe("the usual month", () => {
  const history = ["2026-06-10", "2026-07-10", "2026-08-10", "2026-09-10", "2026-10-10"].map((date, i) => ({ expenseDate: d(date), amount: [300, 280, 900, 310, 300][i] }));

  it("is the median of the complete months, so one big month doesn't skew it", () => {
    expect(typicalMonth(history, NOW, d("2026-06-10"))).toEqual({ amount: 300, months: 5 });
  });

  it("counts a month with nothing spent as zero", () => {
    // Since May: May is empty, so six months, middle values 300 and 300.
    expect(typicalMonth(history, NOW, d("2026-05-01"))?.months).toBe(6);
  });

  it("averages when there are fewer than three months", () => {
    expect(typicalMonth(history, NOW, d("2026-09-01"))).toEqual({ amount: 305, months: 2 });
  });

  it("has nothing to go on before a full month", () => {
    expect(typicalMonth(history, NOW, d("2026-11-02"))).toBeNull();
    expect(typicalMonth(history, NOW, null)).toBeNull();
  });
});

describe("the forecast", () => {
  const history = ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"].map((m) => expense(`${m}-10`, 300));
  const result = buildForecast({
    now: NOW,
    horizon: 3,
    currency: "EUR",
    subscriptions: [sub(), sub({ id: "s2", currency: "USD" })],
    contracts: [contract({ supplierId: "sup1" })],
    expenses: [
      ...history,
      expense("2026-11-03", 120),
      expense("2026-11-29", 50, { status: "PLANNED" }),
      expense("2026-11-15", 999, { status: "CANCELLED" }),
      expense("2026-12-20", 400, { status: "PLANNED" }),
      expense("2027-01-10", 200, { status: "PLANNED", supplierId: "sup1" }),
    ],
    since: d("2026-05-10"),
  });
  const month = (m: string) => result.months.find((x) => x.month === m)!;

  it("shows six past months, this one and the horizon", () => {
    expect(result.months.map((m) => m.kind)).toEqual(["past", "past", "past", "past", "past", "past", "current", "future", "future", "future"]);
    expect(result.typical).toEqual({ amount: 300, months: 6 });
  });

  it("counts past months from what was recorded", () => {
    expect(month("2026-10")).toMatchObject({ subscriptions: 100, contracts: 0, expenses: 300, estimate: 0, total: 400, spentSoFar: null });
  });

  it("splits this month into spent so far, still to come and estimated", () => {
    // 120 + 50 entered, cancelled one ignored: 130 more expected to reach a usual 300.
    expect(month("2026-11")).toMatchObject({ subscriptions: 100, contracts: 0, expenses: 170, estimate: 130, total: 400, spentSoFar: 220 });
  });

  it("adds no estimate when a month already has more planned than usual", () => {
    expect(month("2026-12")).toMatchObject({ subscriptions: 100, contracts: 200, expenses: 400, estimate: 0, total: 700 });
  });

  it("doesn't count a contract twice in a month with an expense from its supplier", () => {
    // The supplier's expense replaces the contract charge and doesn't lower the everyday estimate.
    expect(month("2027-01")).toMatchObject({ subscriptions: 100, contracts: 0, expenses: 200, estimate: 300, total: 600 });
  });

  it("adds up the months ahead, scheduled and estimated apart", () => {
    expect(result.ahead).toEqual({ scheduled: 1300, estimate: 600, total: 1900 });
  });

  it("leaves other currencies out and says how many", () => {
    expect(result.otherCurrencies).toBe(1);
  });

  it("lists the payments due in the next 90 days by date, unpaid ones only", () => {
    expect(result.upcoming[0]).toMatchObject({ kind: "expense", amount: 50 });
    expect(result.upcoming.map((c) => c.date.getTime())).toEqual([...result.upcoming.map((c) => c.date.getTime())].sort((a, b) => a - b));
    expect(result.upcoming.every((c) => c.date >= d("2026-11-27"))).toBe(true);
  });
});

describe("budgets at the end of the period", () => {
  const expenses = [
    ...["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"].map((m) => expense(`${m}-10`, 300)),
    expense("2026-11-03", 120),
    expense("2026-11-29", 50, { status: "PLANNED" }),
  ];
  const budget = (amount: number) => ({ scope: "ALL" as const, category: null, departmentId: null, period: "MONTHLY" as const, amount, currency: "EUR", warnAt: 80 });

  it("adds the usual spending still to come to what is committed", () => {
    // Committed 120 + 100 subscriptions + 50 planned; usual 300 minus 170 entered.
    expect(budgetOutlook(budget(1000), expenses, 100, NOW, d("2026-05-10"))).toMatchObject({ projected: 400, estimate: 130, level: "ok" });
  });

  it("warns before the budget runs out, and says when it will", () => {
    expect(budgetOutlook(budget(450), expenses, 100, NOW, d("2026-05-10")).level).toBe("warning");
    expect(budgetOutlook(budget(380), expenses, 100, NOW, d("2026-05-10")).level).toBe("over");
  });

  it("estimates nothing for a budget of subscriptions only", () => {
    expect(budgetOutlook({ ...budget(1000), scope: "SUBSCRIPTIONS" }, expenses, 100, NOW, d("2026-05-10")).estimate).toBe(0);
  });
});
