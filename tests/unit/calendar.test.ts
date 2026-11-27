import { describe, expect, it } from "vitest";
import { isMonthKey, monthBounds, monthGrid, shiftMonth, type CalendarEvent } from "@/lib/calendar";
import { feedUrl, hashFeedToken, icsSummary, isFeedToken, newFeedToken } from "@/server/calendar/feed";
import { buildIcs, escapeText, fold } from "@/server/calendar/ics";
import { buildCalendar, summarize, type CalendarExpense } from "@/server/calendar/rules";
import type { ForecastContract, ForecastSub } from "@/server/forecast/rules";

/** 27 Nov 2026, midday local time. */
const NOW = new Date(2026, 10, 27, 12);
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const NOVEMBER = monthBounds("2026-11");
const DECEMBER = monthBounds("2026-12");

const sub = (over: Partial<ForecastSub> = {}): ForecastSub => ({
  id: "s1",
  name: "Slack",
  amount: 125,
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

const expense = (over: Partial<CalendarExpense> = {}): CalendarExpense => ({
  id: "e1",
  description: "Bolletta luce",
  amount: 318,
  currency: "EUR",
  expenseDate: d("2026-11-10"),
  dueDate: d("2026-11-20"),
  status: "INVOICED",
  ...over,
});

const calendar = (range: { from: Date; to: Date }, input: { subscriptions?: ForecastSub[]; contracts?: ForecastContract[]; expenses?: CalendarExpense[] }) =>
  buildCalendar({ now: NOW, ...range, subscriptions: [], contracts: [], expenses: [], ...input });
const brief = (events: CalendarEvent[]) => events.map((e) => `${e.date} ${e.kind} ${e.title}`);

describe("months", () => {
  it("accepts only real month keys", () => {
    expect(isMonthKey("2026-11")).toBe(true);
    for (const bad of ["2026-13", "2026-00", "2026-1", "26-11", "2026-11-01", "abc"]) expect(isMonthKey(bad), bad).toBe(false);
  });

  it("moves across the year end in both directions", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-11", 14)).toBe("2028-01");
  });

  it("lays a month on weeks that start on Monday", () => {
    const weeks = monthGrid("2026-11"); // 1 Nov 2026 is a Sunday
    expect(weeks[0]).toEqual(["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"]);
    expect(weeks.at(-1)![0]).toBe("2026-11-30");
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    // February 2027 starts on a Monday and fits in exactly four weeks.
    expect(monthGrid("2027-02")).toHaveLength(4);
  });
});

describe("what goes on the calendar", () => {
  it("puts a subscription on its renewal days, with its price", () => {
    const events = calendar(DECEMBER, { subscriptions: [sub()] });
    expect(events).toMatchObject([{ date: "2026-12-05", kind: "renewal", title: "Slack", amount: 125, currency: "EUR", href: "/subscriptions/s1" }]);
  });

  it("steps yearly and quarterly cycles from the renewal date", () => {
    const yearly = sub({ id: "y", billingCycle: "ANNUAL", nextRenewalDate: d("2027-03-15") });
    expect(calendar(DECEMBER, { subscriptions: [yearly] })).toEqual([]);
    expect(brief(calendar(monthBounds("2027-03"), { subscriptions: [yearly] }))).toEqual(["2027-03-15 renewal Slack"]);
    const quarterly = sub({ id: "q", billingCycle: "QUARTERLY", nextRenewalDate: d("2026-12-01") });
    expect(brief(calendar(monthBounds("2027-03"), { subscriptions: [quarterly] }))).toEqual(["2027-03-01 renewal Slack"]);
  });

  it("leaves out subscriptions with no real charge date", () => {
    const usage = sub({ billingCycle: "USAGE_BASED" });
    const undated = sub({ nextRenewalDate: null });
    const cancelled = sub({ status: "CANCELLED", cancelledAt: d("2026-11-01") });
    expect(calendar(DECEMBER, { subscriptions: [usage, undated, cancelled] })).toEqual([]);
  });

  it("marks the day a trial starts costing, and later charges as renewals", () => {
    const trial = sub({ status: "TRIAL", nextRenewalDate: d("2026-12-02") });
    expect(brief(calendar(DECEMBER, { subscriptions: [trial] }))).toEqual(["2026-12-02 trial Slack"]);
    expect(brief(calendar(monthBounds("2027-01"), { subscriptions: [trial] }))).toEqual(["2027-01-02 renewal Slack"]);
  });

  it("shows contract payments from today on, never the past ones", () => {
    const events = calendar(NOVEMBER, { contracts: [contract()] });
    // Billed on the 10th of each month: November's payment is behind us.
    expect(events).toEqual([]);
    expect(brief(calendar(DECEMBER, { contracts: [contract()] }))).toEqual(["2026-12-10 contract Pulizie"]);
  });

  it("marks the last day to cancel a contract that renews by itself", () => {
    const renewing = contract({ endDate: d("2026-12-31"), autoRenew: true, noticeDays: 30, amount: null });
    expect(brief(calendar(DECEMBER, { contracts: [renewing] }))).toEqual(["2026-12-01 notice Pulizie"]);
  });

  it("marks the end of a contract that stops, not of one that renews", () => {
    const ending = contract({ endDate: d("2026-12-20"), amount: null });
    expect(brief(calendar(DECEMBER, { contracts: [ending] }))).toEqual(["2026-12-20 contractEnd Pulizie"]);
    const renewing = contract({ endDate: d("2026-12-20"), autoRenew: true, amount: null });
    expect(brief(calendar(DECEMBER, { contracts: [renewing] })).some((line) => line.includes("contractEnd"))).toBe(false);
  });

  it("shows unpaid expenses on their due date and flags the overdue ones", () => {
    const events = calendar(NOVEMBER, {
      expenses: [
        expense(),
        expense({ id: "e2", description: "Affitto", dueDate: null, expenseDate: d("2026-11-30"), status: "PLANNED", amount: 2400 }),
        expense({ id: "e3", description: "Pagata", status: "PAID" }),
        expense({ id: "e4", description: "Annullata", status: "CANCELLED" }),
      ],
    });
    expect(events.map((e) => [e.date, e.title, e.overdue])).toEqual([
      ["2026-11-20", "Bolletta luce", true],
      ["2026-11-30", "Affitto", false],
    ]);
  });

  it("orders a day's entries by amount, deadlines last", () => {
    const events = calendar(DECEMBER, {
      subscriptions: [sub({ id: "a", name: "Piccolo", amount: 10, nextRenewalDate: d("2026-12-01") }), sub({ id: "b", name: "Grande", amount: 900, nextRenewalDate: d("2026-12-01") })],
      contracts: [contract({ endDate: d("2026-12-31"), autoRenew: true, noticeDays: 30, amount: null })],
    });
    expect(events.map((e) => e.title)).toEqual(["Grande", "Piccolo", "Pulizie"]);
  });

  it("adds up what is still to pay, per currency, and counts the rest", () => {
    const events = calendar(NOVEMBER, {
      subscriptions: [sub({ id: "a", nextRenewalDate: d("2026-11-05") }), sub({ id: "b", nextRenewalDate: d("2026-11-29"), amount: 50 }), sub({ id: "c", currency: "USD", nextRenewalDate: d("2026-11-30"), amount: 20 })],
      contracts: [contract({ endDate: d("2026-11-30"), amount: null })],
      expenses: [expense()],
    });
    const s = summarize(events, NOW);
    // The renewal on the 5th is behind us; the overdue bill still has to be paid.
    expect(s.due).toEqual([
      { currency: "EUR", amount: 368 },
      { currency: "USD", amount: 20 },
    ]);
    expect(s.total).toEqual([
      { currency: "EUR", amount: 493 },
      { currency: "USD", amount: 20 },
    ]);
    expect(s).toMatchObject({ renewals: 3, deadlines: 1, overdue: 1 });
  });
});

describe("calendar feed", () => {
  it("makes addresses that can't be guessed and stores only their hash", () => {
    const a = newFeedToken();
    const b = newFeedToken();
    expect(isFeedToken(a.token)).toBe(true);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashFeedToken(a.token));
    expect(a.hash).toHaveLength(64);
    expect(a.hash).not.toContain(a.token);
    expect(feedUrl("https://app.example.com/", a.token)).toBe(`https://app.example.com/api/calendar/${a.token}.ics`);
  });

  it("refuses anything that isn't one of its tokens", () => {
    for (const bad of ["", "abc", "../../etc/passwd", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}%`]) expect(isFeedToken(bad), bad).toBe(false);
  });

  const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
    id: "renewal:s1:2026-12-05",
    date: "2026-12-05",
    kind: "renewal",
    title: "Slack",
    amount: 125,
    currency: "EUR",
    href: "/subscriptions/s1",
    overdue: false,
    ...over,
  });
  const options = { name: "SpendPilot · Acme", baseUrl: "https://app.example.com", now: new Date("2026-11-27T10:00:00Z"), summary: (e: CalendarEvent) => `Rinnovo: ${e.title}` };

  it("writes all-day events that end the next day", () => {
    const ics = buildIcs([event(), event({ id: "renewal:s2:2026-12-31", date: "2026-12-31" })], options);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("UID:renewal:s1:2026-12-05@spendpilot\r\n");
    expect(ics).toContain("DTSTAMP:20261127T100000Z\r\n");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205\r\nDTEND;VALUE=DATE:20261206\r\n");
    // 31 December ends on 1 January.
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n");
    expect(ics).toContain("URL:https://app.example.com/subscriptions/s1\r\n");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    // Every line break is CRLF.
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("escapes what a name could break", () => {
    expect(escapeText("Acme, Inc.; a\\b\nnext")).toBe("Acme\\, Inc.\\; a\\\\b\\nnext");
    const ics = buildIcs([event({ title: "Rossi, Bianchi; soci" })], { ...options, summary: (e) => e.title });
    expect(ics).toContain("SUMMARY:Rossi\\, Bianchi\\; soci\r\n");
  });

  it("folds long lines at 75 bytes without splitting a character", () => {
    const line = `SUMMARY:${"è".repeat(60)}`; // 8 + 120 bytes
    const folded = fold(line);
    const parts = folded.split("\r\n ");
    expect(parts.length).toBeGreaterThan(1);
    const bytes = (s: string) => new TextEncoder().encode(s).length;
    expect(bytes(parts[0])).toBeLessThanOrEqual(75);
    for (const part of parts.slice(1)) expect(bytes(part)).toBeLessThanOrEqual(74);
    expect(parts.join("")).toBe(line);
    expect(fold("SHORT")).toBe("SHORT");
  });

  it("titles each event in the reader's words, with the amount when there is one", () => {
    const text = (key: string, values: Record<string, string>) => `${key}|${values.title}|${values.amount}`;
    const money = (amount: number, currency: string) => `${amount} ${currency}`;
    expect(icsSummary(event(), text, money)).toBe("ics_renewal|Slack|125 EUR");
    expect(icsSummary(event({ kind: "notice", amount: null, currency: null }), text, money)).toBe("ics_notice|Slack|");
  });
});
