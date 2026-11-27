import { describe, expect, it } from "vitest";
import { duplicateGroups, firstLookAlike, looksSame, type DupExpense } from "@/server/expenses/duplicates";

let seq = 0;
const e = (over: Partial<DupExpense> = {}): DupExpense => {
  seq += 1;
  return {
    id: `e${seq}`,
    description: `Spesa ${seq}`,
    supplierId: null,
    amount: 120,
    currency: "EUR",
    expenseDate: new Date(Date.UTC(2026, 10, 10)),
    invoiceNumber: null,
    status: "PAID",
    duplicateOk: false,
    ...over,
  };
};
const day = (d: number) => new Date(Date.UTC(2026, 10, d));

describe("look-alike expenses", () => {
  it("match on supplier, amount and a date a few days apart", () => {
    expect(looksSame(e({ supplierId: "s1" }), e({ supplierId: "s1", expenseDate: day(13) }))).toBe(true);
    expect(looksSame(e({ supplierId: "s1" }), e({ supplierId: "s1", expenseDate: day(20) }))).toBe(false);
    expect(looksSame(e({ supplierId: "s1" }), e({ supplierId: "s1", amount: 121 }))).toBe(false);
    expect(looksSame(e({ supplierId: "s1" }), e({ supplierId: "s2" }))).toBe(false);
  });

  it("without a supplier, need the same description (accents, case and spaces aside)", () => {
    expect(looksSame(e({ description: "Pranzo cliente" }), e({ description: "pranzo  CLIENTE" }))).toBe(true);
    expect(looksSame(e({ description: "Caffè" }), e({ description: "Caffe" }))).toBe(true);
    expect(looksSame(e({ description: "Pranzo" }), e({ description: "Cena" }))).toBe(false);
  });

  it("match on the same invoice number from the same supplier, whatever the amount", () => {
    const a = e({ supplierId: "s1", invoiceNumber: "FT 2026/14", amount: 100, expenseDate: day(1) });
    const b = e({ supplierId: "s1", invoiceNumber: "ft-2026-14", amount: 122, expenseDate: day(25) });
    expect(looksSame(a, b)).toBe(true);
    expect(looksSame(a, { ...b, supplierId: "s2" })).toBe(false);
  });

  it("never match across currencies", () => {
    expect(looksSame(e({ supplierId: "s1" }), e({ supplierId: "s1", currency: "USD" }))).toBe(false);
  });
});

describe("duplicate groups", () => {
  it("group look-alikes together, oldest first, and leave the rest out", () => {
    const a = e({ supplierId: "s1", expenseDate: day(12) });
    const b = e({ supplierId: "s1", expenseDate: day(10) });
    const c = e({ supplierId: "s1", expenseDate: day(11) });
    const alone = e({ supplierId: "s9", amount: 999 });
    const groups = duplicateGroups([a, b, c, alone]);
    expect(groups).toHaveLength(1);
    expect(groups[0].map((x) => x.id)).toEqual([b.id, c.id, a.id]);
  });

  it("skip cancelled expenses and groups already marked as not duplicates", () => {
    expect(duplicateGroups([e({ supplierId: "s1" }), e({ supplierId: "s1", status: "CANCELLED" })])).toEqual([]);
    const ok1 = e({ supplierId: "s1", duplicateOk: true });
    const ok2 = e({ supplierId: "s1", duplicateOk: true });
    expect(duplicateGroups([ok1, ok2])).toEqual([]);
    // A new look-alike brings the group back.
    expect(duplicateGroups([ok1, ok2, e({ supplierId: "s1" })])).toHaveLength(1);
  });

  it("find the first look-alike of a new expense", () => {
    const old = e({ supplierId: "s1" });
    expect(firstLookAlike(e({ supplierId: "s1" }), [e({ supplierId: "s2" }), old])?.id).toBe(old.id);
    expect(firstLookAlike(e({ supplierId: "s3" }), [old])).toBeNull();
  });
});
