import { describe, expect, it } from "vitest";
import { parseAmount } from "@/lib/amount";

describe("parseAmount", () => {
  it("reads Italian amounts", () => {
    expect(parseAmount("1.250,50")).toBe(1250.5);
    expect(parseAmount("1250,50")).toBe(1250.5);
    expect(parseAmount("2.500")).toBe(2500);
    expect(parseAmount("1.250.000")).toBe(1_250_000);
    expect(parseAmount("38,90")).toBe(38.9);
    expect(parseAmount("2,5")).toBe(2.5);
  });

  it("reads English amounts", () => {
    expect(parseAmount("1,250.50")).toBe(1250.5);
    expect(parseAmount("1250.50")).toBe(1250.5);
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount("1,234,567")).toBe(1_234_567);
  });

  it("ignores spaces and currency symbols", () => {
    expect(parseAmount(" € 1 250,00 ")).toBe(1250);
    expect(parseAmount("$99")).toBe(99);
  });

  it("is null when empty and NaN when it isn't a number", () => {
    expect(parseAmount("   ")).toBeNull();
    expect(Number.isNaN(parseAmount("dodici"))).toBe(true);
    expect(Number.isNaN(parseAmount("1,2,3"))).toBe(true);
  });
});
