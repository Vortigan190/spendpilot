import { describe, expect, it } from "vitest";
import { canDecide, canMarkPurchased, canWithdraw, isOpen, shownStatus, subscriptionCycle, totals, yearlyCost, type RequestLike } from "@/server/requests/rules";

const request = (over: Partial<RequestLike> = {}): RequestLike => ({ status: "PENDING", purchasedAt: null, requesterId: "sam", ...over });
const bought = new Date("2026-11-20T10:00:00Z");

describe("what a request is doing", () => {
  it("reads as bought once an approved one has been purchased", () => {
    expect(shownStatus(request())).toBe("PENDING");
    expect(shownStatus(request({ status: "APPROVED" }))).toBe("APPROVED");
    expect(shownStatus(request({ status: "APPROVED", purchasedAt: bought }))).toBe("PURCHASED");
    expect(shownStatus(request({ status: "REJECTED" }))).toBe("REJECTED");
  });

  it("stays open until it is bought, declined or withdrawn", () => {
    expect(isOpen(request())).toBe(true);
    expect(isOpen(request({ status: "APPROVED" }))).toBe(true);
    expect(isOpen(request({ status: "APPROVED", purchasedAt: bought }))).toBe(false);
    expect(isOpen(request({ status: "REJECTED" }))).toBe(false);
    expect(isOpen(request({ status: "CANCELLED" }))).toBe(false);
  });

  it("counts a year of a monthly price, and a one-off once", () => {
    expect(yearlyCost(45, "MONTHLY")).toBe(540);
    expect(yearlyCost(1200, "YEARLY")).toBe(1200);
    expect(yearlyCost(899.99, "ONE_TIME")).toBe(899.99);
    expect(yearlyCost(0.1, "MONTHLY")).toBe(1.2);
  });

  it("turns recurring requests into the matching subscription cycle", () => {
    expect(subscriptionCycle("MONTHLY")).toBe("MONTHLY");
    expect(subscriptionCycle("YEARLY")).toBe("ANNUAL");
    expect(subscriptionCycle("ONE_TIME")).toBeNull();
  });
});

describe("who decides", () => {
  it("lets managers and up decide, never members or viewers", () => {
    expect(canDecide("MANAGER", "casey", request())).toBe(true);
    expect(canDecide("ADMIN", "jordan", request())).toBe(true);
    expect(canDecide("OWNER", "alex", request())).toBe(true);
    expect(canDecide("EDITOR", "taylor", request())).toBe(false);
    expect(canDecide("VIEWER", "kim", request())).toBe(false);
  });

  it("doesn't let a manager decide their own request, but an admin or the owner may", () => {
    expect(canDecide("MANAGER", "sam", request())).toBe(false);
    expect(canDecide("ADMIN", "sam", request())).toBe(true);
    expect(canDecide("OWNER", "sam", request())).toBe(true);
  });

  it("decides only once", () => {
    for (const status of ["APPROVED", "REJECTED", "CANCELLED"] as const) expect(canDecide("OWNER", "alex", request({ status })), status).toBe(false);
  });

  it("still works for a request whose author has left", () => {
    expect(canDecide("MANAGER", "casey", request({ requesterId: null }))).toBe(true);
    expect(canWithdraw("EDITOR", "taylor", request({ requesterId: null }))).toBe(false);
  });
});

describe("who withdraws and who closes", () => {
  it("lets the person who asked take it back while it waits, and an admin too", () => {
    expect(canWithdraw("VIEWER", "sam", request())).toBe(true);
    expect(canWithdraw("EDITOR", "taylor", request())).toBe(false);
    expect(canWithdraw("MANAGER", "casey", request())).toBe(false);
    expect(canWithdraw("ADMIN", "jordan", request())).toBe(true);
    expect(canWithdraw("VIEWER", "sam", request({ status: "APPROVED" }))).toBe(false);
  });

  it("marks as bought only what was approved and isn't bought yet", () => {
    const approved = request({ status: "APPROVED" });
    expect(canMarkPurchased("VIEWER", "sam", approved)).toBe(true);
    expect(canMarkPurchased("MANAGER", "casey", approved)).toBe(true);
    expect(canMarkPurchased("EDITOR", "taylor", approved)).toBe(false);
    expect(canMarkPurchased("OWNER", "alex", request())).toBe(false);
    expect(canMarkPurchased("OWNER", "alex", request({ status: "APPROVED", purchasedAt: bought }))).toBe(false);
  });
});

describe("totals", () => {
  it("counts each stage and what waiting requests would cost a year, per currency", () => {
    const row = (over: Partial<RequestLike & { amount: number; currency: string; cadence: "ONE_TIME" | "MONTHLY" | "YEARLY" }>) => ({
      ...request(),
      amount: 10,
      currency: "EUR",
      cadence: "MONTHLY" as const,
      ...over,
    });
    const result = totals([
      row({ amount: 45 }),
      row({ amount: 300, cadence: "ONE_TIME" }),
      row({ amount: 20, currency: "USD", cadence: "YEARLY" }),
      row({ status: "APPROVED" }),
      row({ status: "APPROVED", purchasedAt: bought }),
      row({ status: "REJECTED", amount: 9999 }),
      row({ status: "CANCELLED", amount: 9999 }),
    ]);
    expect(result).toEqual({
      pending: 3,
      toBuy: 1,
      purchased: 1,
      pendingYearly: [
        { currency: "EUR", amount: 840 },
        { currency: "USD", amount: 20 },
      ],
    });
  });

  it("has nothing to add up with no requests", () => {
    expect(totals([])).toEqual({ pending: 0, toBuy: 0, purchased: 0, pendingYearly: [] });
  });
});
