import { describe, expect, it } from "vitest";
import { planAlerts, type AlertSub } from "@/server/alerts/plan";
import { lastCharge, planMissingInvoices, type InvoiceSub } from "@/server/invoices/missing";
import { idleSeats, idleSeatsTotal } from "@/server/services/seats";
import { NOW, daysFromNow, item } from "./fixtures";

const sub = (over: Partial<InvoiceSub> = {}): InvoiceSub => ({ ...item(over), currency: "EUR", lastPaymentDate: null, ...over });

describe("seats paid for and not used", () => {
  it("prices the empty seats as a share of the plan, over a year", () => {
    expect(idleSeats({ amount: 400, billingCycle: "MONTHLY", seats: 40, seatsUsed: 14 })).toEqual({ unused: 26, seats: 40, yearly: 3120 });
    expect(idleSeats({ amount: 1200, billingCycle: "ANNUAL", seats: 10, seatsUsed: 5 })).toEqual({ unused: 5, seats: 10, yearly: 600 });
  });

  it("leaves normal headroom alone", () => {
    expect(idleSeats({ amount: 1900, billingCycle: "MONTHLY", seats: 190, seatsUsed: 182 })).toBeNull();
    expect(idleSeats({ amount: 100, billingCycle: "MONTHLY", seats: 10, seatsUsed: 10 })).toBeNull();
  });

  it("needs both counts, more than one seat and a recurring price", () => {
    expect(idleSeats({ amount: 100, billingCycle: "MONTHLY", seats: 10, seatsUsed: null })).toBeNull();
    expect(idleSeats({ amount: 100, billingCycle: "MONTHLY", seats: null, seatsUsed: 2 })).toBeNull();
    expect(idleSeats({ amount: 100, billingCycle: "MONTHLY", seats: 1, seatsUsed: 0 })).toBeNull();
    expect(idleSeats({ amount: 100, billingCycle: "ONE_TIME", seats: 10, seatsUsed: 2 })).toBeNull();
  });

  it("adds up the workspace in one currency", () => {
    const total = idleSeatsTotal(
      [
        { amount: 400, billingCycle: "MONTHLY", currency: "EUR", seats: 40, seatsUsed: 14 },
        { amount: 1200, billingCycle: "ANNUAL", currency: "EUR", seats: 10, seatsUsed: 5 },
        { amount: 999, billingCycle: "MONTHLY", currency: "USD", seats: 10, seatsUsed: 1 },
      ],
      "EUR",
    );
    expect(total).toEqual({ yearly: 3720, seats: 31, tools: 2 });
  });

  it("raises an alert keyed by the counts, so a new count is a new finding", () => {
    const s = { ...item({ id: "sub_miro", name: "Miro", amount: 400 }), currency: "EUR", seats: 40, seatsUsed: 14 } as AlertSub;
    const alerts = planAlerts([s], NOW).filter((a) => a.type === "UNUSED_SEATS");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].dedupeKey).toBe("seats:sub_miro:40:14");
    expect(alerts[0].copy.params).toMatchObject({ name: "Miro", unused: 26, seats: 40 });
    expect(planAlerts([{ ...s, status: "CANCELLED" }], NOW).some((a) => a.type === "UNUSED_SEATS")).toBe(false);
  });
});

describe("charges with no invoice on file", () => {
  it("finds the last charge from the payment date or one cycle before the renewal, whichever is later", () => {
    // Renews 25 Nov: the last charge was 25 Oct, one calendar month earlier.
    const last = lastCharge(sub({ billingCycle: "MONTHLY", nextRenewalDate: daysFromNow(10) }), NOW)!;
    expect([last.getMonth(), last.getDate()]).toEqual([9, 25]);
    const old = sub({ billingCycle: "MONTHLY", lastPaymentDate: daysFromNow(-90), nextRenewalDate: daysFromNow(10) });
    expect(lastCharge(old, NOW)! > daysFromNow(-40)).toBe(true);
    expect(lastCharge(sub({ billingCycle: "USAGE_BASED", nextRenewalDate: daysFromNow(10) }), NOW)).toBeNull();
  });

  // Last year's invoice: this tool's invoices are kept here.
  const history = (...ids: string[]) => ids.map((subscriptionId) => ({ subscriptionId, invoiceDate: daysFromNow(-400), createdAt: daysFromNow(-400) }));

  it("asks after a few days, and stops asking after two months", () => {
    const due = sub({ id: "sub_hub", name: "HubSpot", billingCycle: "ANNUAL", lastPaymentDate: daysFromNow(-12) });
    const fresh = sub({ id: "sub_fresh", billingCycle: "ANNUAL", lastPaymentDate: daysFromNow(-2) });
    const stale = sub({ id: "sub_stale", billingCycle: "ANNUAL", lastPaymentDate: daysFromNow(-80) });
    const plan = planMissingInvoices([due, fresh, stale], history("sub_hub", "sub_fresh", "sub_stale"), NOW);
    expect(plan.map((a) => a.subscriptionId)).toEqual(["sub_hub"]);
    expect(plan[0].type).toBe("MISSING_INVOICE");
    expect(plan[0].dedupeKey).toMatch(/^invoice:sub_hub:\d{4}-\d{2}-\d{2}$/);
  });

  it("is satisfied by an invoice for that subscription around the charge", () => {
    const s = sub({ id: "sub_a", billingCycle: "ANNUAL", lastPaymentDate: daysFromNow(-12) });
    const around = [{ subscriptionId: "sub_a", invoiceDate: daysFromNow(-14), createdAt: daysFromNow(-1) }];
    const otherSub = [{ subscriptionId: "sub_b", invoiceDate: daysFromNow(-12), createdAt: daysFromNow(-12) }];
    const tooOld = [{ subscriptionId: "sub_a", invoiceDate: daysFromNow(-120), createdAt: daysFromNow(-120) }];
    const undated = [{ subscriptionId: "sub_a", invoiceDate: null, createdAt: daysFromNow(-3) }];
    expect(planMissingInvoices([s], around, NOW)).toEqual([]);
    expect(planMissingInvoices([s], undated, NOW)).toEqual([]);
    expect(planMissingInvoices([s], [...otherSub, ...history("sub_a")], NOW)).toHaveLength(1);
    expect(planMissingInvoices([s], tooOld, NOW)).toHaveLength(1);
  });

  it("stays quiet about tools whose invoices were never kept here", () => {
    const s = sub({ id: "sub_new", billingCycle: "ANNUAL", lastPaymentDate: daysFromNow(-12) });
    expect(planMissingInvoices([s], [], NOW)).toEqual([]);
    expect(planMissingInvoices([s], history("sub_new"), NOW)).toHaveLength(1);
  });

  it("skips trials, free tools and tools not running on the charge day", () => {
    const base = { id: "sub_k", billingCycle: "ANNUAL" as const, lastPaymentDate: daysFromNow(-12) };
    const kept = history("sub_k");
    expect(planMissingInvoices([sub({ ...base, status: "TRIAL" })], kept, NOW)).toEqual([]);
    expect(planMissingInvoices([sub({ ...base, amount: 0 })], kept, NOW)).toEqual([]);
    expect(planMissingInvoices([sub({ ...base, createdAt: daysFromNow(-5) })], kept, NOW)).toEqual([]);
  });
});
