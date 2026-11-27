import { describe, expect, it } from "vitest";
import { addMonths, contractAlerts, groupQuotes, quoteStatus, termOf, yearlyValue, type ContractLike } from "@/server/contracts/rules";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const NOW = new Date(2026, 10, 28, 12); // 28 Nov 2026, local

const c = (over: Partial<ContractLike> = {}): ContractLike => ({
  startDate: day("2025-01-01"),
  endDate: day("2025-12-31"),
  autoRenew: true,
  renewalMonths: 12,
  noticeDays: 90,
  cancelledAt: null,
  amount: 100,
  billing: "MONTHLY",
  ...over,
});
const ymd = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

describe("addMonths", () => {
  it("keeps the day, or the month's last day", () => {
    expect(ymd(addMonths(day("2026-01-31"), 1))).toBe("2026-02-28");
    expect(ymd(addMonths(day("2025-12-31"), 12))).toBe("2026-12-31");
    expect(ymd(addMonths(day("2026-11-15"), 3))).toBe("2027-02-15");
  });
});

describe("termOf", () => {
  it("rolls an auto-renewing contract into its current term, with the notice deadline", () => {
    const t = termOf(c(), NOW);
    expect(ymd(t.termEnd)).toBe("2026-12-31");
    expect(t.renewals).toBe(1);
    expect(ymd(t.noticeBy)).toBe("2026-10-02"); // 90 days before: already passed
    expect(t.state).toBe("active");
    expect(t.daysToNotice).toBeLessThan(0);
  });

  it("says 'renewing' when the notice deadline is within 30 days", () => {
    const t = termOf(c({ endDate: day("2027-02-15"), noticeDays: 60 }), NOW); // notice by 2026-12-17
    expect(ymd(t.noticeBy)).toBe("2026-12-17");
    expect(t.state).toBe("renewing");
    expect(t.daysToNotice).toBe(19);
  });

  it("ends a contract that doesn't renew, and says 'ending' in its last 30 days", () => {
    expect(termOf(c({ autoRenew: false }), NOW).state).toBe("ended");
    const t = termOf(c({ autoRenew: false, endDate: day("2026-12-20") }), NOW);
    expect(t).toMatchObject({ state: "ending", noticeBy: null, daysToEnd: 22 });
  });

  it("stops renewing once notice is given, and ends with that term", () => {
    const given = c({ cancelledAt: day("2026-09-01") }); // before the term ending 2026-12-31
    expect(termOf(given, NOW)).toMatchObject({ state: "cancelled", noticeBy: null });
    expect(ymd(termOf(given, NOW).termEnd)).toBe("2026-12-31");
    expect(termOf(given, new Date(2027, 0, 5)).state).toBe("ended");
  });

  it("handles contracts not started yet and open-ended ones", () => {
    expect(termOf(c({ startDate: day("2027-01-01"), endDate: day("2027-12-31") }), NOW).state).toBe("upcoming");
    expect(termOf(c({ endDate: null }), NOW)).toMatchObject({ state: "active", termEnd: null, noticeBy: null });
  });

  it("uses the end of the term as the deadline when no notice is needed", () => {
    const t = termOf(c({ noticeDays: 0, endDate: day("2026-12-10") }), NOW);
    expect(ymd(t.noticeBy)).toBe("2026-12-10");
  });
});

describe("contractAlerts", () => {
  it("warns about the notice deadline, critical in the last week", () => {
    const [a] = contractAlerts("k1", c({ endDate: day("2027-02-15"), noticeDays: 60 }), NOW);
    expect(a).toMatchObject({ kind: "CONTRACT_NOTICE", severity: "WARNING", date: "2026-12-17", dedupeKey: "contract-notice:k1:2026-12-17" });
    const [b] = contractAlerts("k1", c({ endDate: day("2027-01-31"), noticeDays: 60 }), NOW); // notice by 2026-12-02
    expect(b.severity).toBe("CRITICAL");
  });

  it("tells when a contract ends without renewing", () => {
    expect(contractAlerts("k2", c({ autoRenew: false, endDate: day("2026-12-20") }), NOW)).toEqual([
      expect.objectContaining({ kind: "CONTRACT_ENDING", date: "2026-12-20", daysLeft: 22 }),
    ]);
    expect(contractAlerts("k3", c({ autoRenew: false, endDate: day("2027-06-30") }), NOW)).toEqual([]);
  });
});

describe("yearlyValue", () => {
  it("multiplies by the periods in a year; one-off counts once", () => {
    expect(yearlyValue({ amount: 100, billing: "MONTHLY" })).toBe(1200);
    expect(yearlyValue({ amount: 300, billing: "QUARTERLY" })).toBe(1200);
    expect(yearlyValue({ amount: 5000, billing: "ONE_OFF" })).toBe(5000);
    expect(yearlyValue({ amount: null, billing: "YEARLY" })).toBeNull();
  });
});

describe("quotes", () => {
  it("expire when still pending past their date", () => {
    expect(quoteStatus({ status: "PENDING", validUntil: day("2026-11-27") }, NOW)).toBe("EXPIRED");
    expect(quoteStatus({ status: "PENDING", validUntil: day("2026-11-28") }, NOW)).toBe("PENDING");
    expect(quoteStatus({ status: "APPROVED", validUntil: day("2026-01-01") }, NOW)).toBe("APPROVED");
  });

  it("are grouped by request, cheapest open one marked", () => {
    const q = (id: string, request: string | null, amount: number, shown: "PENDING" | "EXPIRED" = "PENDING") => ({
      id,
      request,
      amount,
      currency: "EUR",
      shown,
    });
    const groups = groupQuotes([q("a", "Brochure fiera", 620), q("b", "brochure fiera ", 540), q("c", "Brochure fiera", 400, "EXPIRED"), q("d", null, 90)]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ request: "Brochure fiera", cheapestId: "b" });
    expect(groups[0].quotes.map((x) => x.id)).toEqual(["c", "b", "a"]);
    expect(groups[1]).toMatchObject({ request: null, cheapestId: null });
  });
});
