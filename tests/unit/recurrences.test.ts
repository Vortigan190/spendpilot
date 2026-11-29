import { describe, expect, it } from "vitest";
import { findRecurrences, recurrenceKey, type RecurrenceExpense } from "@/server/expenses/recurrences";

let n = 0;
const expense = (date: string, amount: number, over: Partial<RecurrenceExpense> = {}): RecurrenceExpense => ({
  id: `e${(n += 1)}`,
  description: "Canone servizio",
  supplierName: "Aruba",
  amount,
  currency: "EUR",
  expenseDate: new Date(`${date}T12:00:00Z`),
  ...over,
});

describe("recurrence key", () => {
  it("prefers the supplier and drops numbers, months and punctuation from wordings", () => {
    expect(recurrenceKey({ supplierName: "Aruba S.p.A.", description: "Fattura 123" })).toBe("aruba s p a");
    expect(recurrenceKey({ supplierName: null, description: "Fattura n. 1042 - AWS novembre" })).toBe("fattura n aws");
    expect(recurrenceKey({ supplierName: null, description: "Fattura n. 1136 - AWS dicembre" })).toBe("fattura n aws");
    expect(recurrenceKey({ supplierName: "  ", description: "Hosting 2026" })).toBe("hosting");
  });
});

describe("recurring charges in the expenses", () => {
  it("reads three steady monthly charges as a monthly subscription", () => {
    const found = findRecurrences([expense("2026-08-04", 59), expense("2026-09-04", 59), expense("2026-10-05", 61)]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ name: "Aruba", amount: 61, billingCycle: "MONTHLY", occurrences: 3, currency: "EUR" });
    expect(found[0].nextEstimate.toISOString().slice(0, 10)).toBe("2026-11-05");
    expect(found[0].expenseIds).toHaveLength(3);
  });

  it("needs only two charges a year apart for a yearly one", () => {
    const found = findRecurrences([expense("2025-11-10", 240), expense("2026-11-12", 252)]);
    expect(found).toHaveLength(1);
    expect(found[0].billingCycle).toBe("ANNUAL");
  });

  it("rejects two charges a month apart: too little proof for monthly", () => {
    expect(findRecurrences([expense("2026-09-04", 59), expense("2026-10-04", 59)])).toEqual([]);
  });

  it("rejects an uneven rhythm even when the average looks monthly", () => {
    const found = findRecurrences([
      expense("2026-07-01", 59),
      expense("2026-07-10", 59),
      expense("2026-09-03", 59),
      expense("2026-10-01", 59),
    ]);
    expect(found).toEqual([]);
  });

  it("rejects amounts that drift too far to be the same charge", () => {
    expect(findRecurrences([expense("2026-08-04", 50), expense("2026-09-04", 90), expense("2026-10-04", 50)])).toEqual([]);
  });

  it("keeps charges in different currencies apart", () => {
    const found = findRecurrences([
      expense("2026-08-04", 59),
      expense("2026-09-04", 59),
      expense("2026-10-04", 59, { currency: "USD" }),
    ]);
    expect(found).toEqual([]);
  });

  it("counts an invoice and its copy on the same day once", () => {
    const found = findRecurrences([
      expense("2026-08-04", 59),
      expense("2026-08-04", 59),
      expense("2026-09-04", 59),
      expense("2026-10-04", 59),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].occurrences).toBe(3);
  });

  it("groups by wording when there is no supplier, across invoice numbers and months", () => {
    const found = findRecurrences([
      expense("2026-08-01", 120, { supplierName: null, description: "Fattura n. 88 - Hosting agosto" }),
      expense("2026-09-01", 120, { supplierName: null, description: "Fattura n. 95 - Hosting settembre" }),
      expense("2026-10-01", 120, { supplierName: null, description: "Fattura n. 103 - Hosting ottobre" }),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe("Fattura n. 103 - Hosting ottobre");
  });

  it("sorts the strongest candidate first and keeps confidence in range", () => {
    const strong = [expense("2026-06-04", 59), expense("2026-07-04", 59), expense("2026-08-04", 59), expense("2026-09-04", 59), expense("2026-10-04", 59)];
    const weak = [
      expense("2026-08-01", 300, { supplierName: "Enel" }),
      expense("2026-09-05", 310, { supplierName: "Enel" }),
      expense("2026-10-02", 290, { supplierName: "Enel" }),
    ];
    const found = findRecurrences([...weak, ...strong]);
    expect(found.map((f) => f.name)).toEqual(["Aruba", "Enel"]);
    for (const f of found) {
      expect(f.confidence).toBeGreaterThanOrEqual(0.3);
      expect(f.confidence).toBeLessThanOrEqual(0.95);
    }
  });
});
