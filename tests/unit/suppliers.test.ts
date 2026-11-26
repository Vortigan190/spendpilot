import { describe, expect, it } from "vitest";
import { PLAN_LIMITS } from "@/lib/plans";
import { formatVat, italianCheckDigit, normalizeVat } from "@/lib/vat";
import { canAddSupplier, findByName, nameKey } from "@/server/suppliers/rules";

describe("normalizeVat", () => {
  it("accepts a real Italian partita IVA (Ferrari's) and adds the prefix", () => {
    expect(normalizeVat("00159560366")).toEqual({ ok: true, value: "IT00159560366", country: "IT" });
    expect(italianCheckDigit("0015956036")).toBe(6);
  });

  it("cleans up spaces, dots and dashes, and a typed prefix", () => {
    expect(normalizeVat("it 123.456.789-03")).toMatchObject({ ok: true, value: "IT12345678903" });
  });

  it("rejects a wrong check digit and the wrong length", () => {
    expect(normalizeVat("12345678901")).toEqual({ ok: false, reason: "checksum" });
    expect(normalizeVat("1234567890")).toEqual({ ok: false, reason: "format" });
    expect(normalizeVat("IT1234567890A")).toEqual({ ok: false, reason: "format" });
    expect(normalizeVat("   ")).toEqual({ ok: false, reason: "format" });
  });

  it("only checks the shape of other countries' numbers", () => {
    expect(normalizeVat("DE 123456789")).toEqual({ ok: true, value: "DE123456789", country: "DE" });
    expect(normalizeVat("123456789", "FR")).toMatchObject({ ok: true, value: "FR123456789" });
    expect(normalizeVat("DE1")).toEqual({ ok: false, reason: "format" });
  });

  it("shows the prefix apart", () => {
    expect(formatVat("IT00159560366")).toBe("IT 00159560366");
  });
});

describe("supplier names", () => {
  it("ignores case, spacing and the company form", () => {
    expect(nameKey("Enel Energia S.p.A.")).toBe("enel energia");
    expect(nameKey("  ENEL   energia spa ")).toBe("enel energia");
    expect(nameKey("Studio Bianchi s.r.l.s.")).toBe("studio bianchi");
    expect(nameKey("Acme Ltd.")).toBe("acme");
    expect(nameKey("Spa Wellness")).toBe("spa wellness"); // only an ending counts
  });

  it("finds the supplier a typed name means, exact names first", () => {
    const list = [{ name: "Enel Energia" }, { name: "Enel Energia SpA" }, { name: "Fastweb" }];
    expect(findByName(list, "enel energia spa")).toBe(list[1]);
    expect(findByName(list, "Enel Energia S.p.A.")?.name).toBe("Enel Energia");
    expect(findByName(list, "TIM")).toBeUndefined();
    expect(findByName(list, "")).toBeUndefined();
  });

  it("allows 25 active suppliers on Solo, 100 on Starter, no limit on Pro", () => {
    expect(canAddSupplier(24, PLAN_LIMITS.SOLO.suppliers)).toBe(true);
    expect(canAddSupplier(25, PLAN_LIMITS.SOLO.suppliers)).toBe(false);
    expect(canAddSupplier(100, PLAN_LIMITS.STARTER.suppliers)).toBe(false);
    expect(canAddSupplier(10_000, PLAN_LIMITS.PRO.suppliers)).toBe(true);
  });
});
