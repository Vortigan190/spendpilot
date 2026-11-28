import { describe, expect, it } from "vitest";
import { convert, inCurrency, parseEcbRates, type FxRates } from "@/lib/fx";

const ECB = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <Cube>
    <Cube time='2026-11-27'>
      <Cube currency='USD' rate='1.0957'/>
      <Cube currency='GBP' rate='0.83504'/>
      <Cube currency='CHF' rate='0.9321'/>
    </Cube>
  </Cube>
</gesmes:Envelope>`;

const rates: FxRates = { date: "2026-11-27", perEuro: { EUR: 1, USD: 1.25, GBP: 0.8 } };

describe("exchange rates", () => {
  it("reads the ECB's daily file", () => {
    expect(parseEcbRates(ECB)).toEqual({ date: "2026-11-27", perEuro: { EUR: 1, USD: 1.0957, GBP: 0.83504, CHF: 0.9321 } });
    expect(parseEcbRates("<html>maintenance</html>")).toBeNull();
  });

  it("converts through the euro, in both directions and across", () => {
    expect(convert(125, "USD", "EUR", rates)).toBe(100);
    expect(convert(100, "EUR", "USD", rates)).toBe(125);
    expect(convert(125, "USD", "GBP", rates)).toBe(80);
    expect(convert(42, "eur", "EUR", null)).toBe(42);
  });

  it("gives nothing rather than guess when a rate is missing", () => {
    expect(convert(100, "USD", "EUR", null)).toBeNull();
    expect(convert(100, "JPY", "EUR", rates)).toBeNull();
  });

  it("brings rows into one currency, counting what it converted and what it left out", () => {
    const rows = [
      { id: "a", amount: 100, currency: "EUR" },
      { id: "b", amount: 125, currency: "USD" },
      { id: "c", amount: 9000, currency: "JPY" },
    ];
    const { rows: out, note } = inCurrency(rows, "EUR", rates);
    expect(out).toEqual([
      { id: "a", amount: 100, currency: "EUR" },
      { id: "b", amount: 100, currency: "EUR" },
    ]);
    expect(note).toEqual({ currency: "EUR", converted: 1, ratesDate: "2026-11-27", excluded: 1 });
    // The rows that came in are untouched.
    expect(rows[1]).toEqual({ id: "b", amount: 125, currency: "USD" });
  });

  it("leaves other currencies out when there are no rates at all", () => {
    const { rows, note } = inCurrency([{ amount: 10, currency: "EUR" }, { amount: 10, currency: "USD" }], "EUR", null);
    expect(rows).toHaveLength(1);
    expect(note).toEqual({ currency: "EUR", converted: 0, ratesDate: null, excluded: 1 });
  });
});
