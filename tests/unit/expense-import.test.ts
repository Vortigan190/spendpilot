import { describe, expect, it } from "vitest";
import {
  DEFAULT_OPTIONS,
  checkRows,
  guessMapping,
  importableByDefault,
  matchCategory,
  matchStatus,
  readCsv,
  type Mapping,
} from "@/server/imports/expense-csv";

const ITALIAN = `﻿Data;Descrizione;Fornitore;Categoria;Importo;IVA;Stato;Scadenza;Reparto
01/11/2026;Affitto ufficio;Immobiliare Navigli;Affitto;2.400,00;432,79;Pagata;;Amministrazione
13/11/2026;"Bolletta luce; ottobre";Enel Energia;Utenze;318,40;57,42;Da pagare;24/11/2026;Amministrazione
14/11/2026;Cena con cliente;;Ristorante;-120,00;;;;Vendite
;Senza data;;;10,00;;;;
15/11/2026;Importo sbagliato;;;dieci;;;;
`;

const noContext = { departments: [{ id: "d1", name: "Amministrazione" }], existing: [] };

describe("readCsv", () => {
  it("reads the separator, quoted fields with separators inside, and drops the BOM", () => {
    const t = readCsv(ITALIAN);
    expect(t.delimiter).toBe(";");
    expect(t.header[0]).toBe("Data");
    expect(t.rows).toHaveLength(5);
    expect(t.rows[1][1]).toBe("Bolletta luce; ottobre");
  });

  it("keeps a line break inside quotes in its field", () => {
    const t = readCsv('date,description,amount\r\n2026-11-01,"Line one\nline two",10\r\n');
    expect(t.rows).toEqual([["2026-11-01", "Line one\nline two", "10"]]);
  });
});

describe("guessMapping", () => {
  it("matches Italian headers", () => {
    const m = guessMapping(readCsv(ITALIAN).header);
    expect(m).toMatchObject({ date: 0, description: 1, supplier: 2, category: 3, amount: 4, vat: 5, status: 6, dueDate: 7, department: 8 });
  });

  it("matches English headers and keeps a due date out of the date field", () => {
    const m = guessMapping(["Due date", "Item", "Total", "Vendor", "Date"]);
    expect(m).toMatchObject({ dueDate: 0, description: 1, amount: 2, supplier: 3, date: 4 });
  });
});

describe("matching free text", () => {
  it("finds categories in both languages", () => {
    expect(matchCategory("Utenze")).toBe("UTILITIES");
    expect(matchCategory("Bolletta gas")).toBe("UTILITIES");
    expect(matchCategory("Travel")).toBe("TRAVEL");
    expect(matchCategory("Pubblicità")).toBe("MARKETING");
    expect(matchCategory("MEALS")).toBe("MEALS");
    expect(matchCategory("Qualcosa")).toBeNull();
  });

  it("finds statuses", () => {
    expect(matchStatus("Pagata")).toBe("PAID");
    expect(matchStatus("da pagare")).toBe("INVOICED");
    expect(matchStatus("cancelled")).toBe("CANCELLED");
    expect(matchStatus("boh")).toBeNull();
  });
});

describe("checkRows", () => {
  const table = readCsv(ITALIAN);
  const mapping = guessMapping(table.header);

  it("turns good rows into expenses with Italian dates and amounts", () => {
    const [rent, bill] = checkRows(table, mapping, DEFAULT_OPTIONS, noContext);
    expect(rent.errors).toEqual([]);
    expect(rent.draft).toMatchObject({
      description: "Affitto ufficio",
      amount: 2400,
      vatAmount: 432.79,
      category: "RENT",
      status: "PAID",
      supplierName: "Immobiliare Navigli",
      departmentId: "d1",
    });
    expect(rent.draft!.expenseDate.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(bill.draft).toMatchObject({ amount: 318.4, status: "INVOICED", category: "UTILITIES" });
    expect(bill.draft!.dueDate!.toISOString().slice(0, 10)).toBe("2026-11-24");
    expect(rent.line).toBe(2);
  });

  it("reports what's missing or unreadable, and what it couldn't match", () => {
    const rows = checkRows(table, mapping, DEFAULT_OPTIONS, noContext);
    expect(rows[3]).toMatchObject({ draft: null, errors: ["noDate"] });
    expect(rows[4]).toMatchObject({ draft: null, errors: ["badAmount"] });
    expect(rows[2].warnings).toContain("departmentUnknown");
  });

  it("takes negatives as expenses when the file has only one sign", () => {
    const rows = checkRows(table, mapping, DEFAULT_OPTIONS, noContext);
    expect(rows[2]).toMatchObject({ skipped: false });
    expect(rows[2].draft).toMatchObject({ amount: 120, category: "MEALS" });
  });

  it("skips income in a file with both signs", () => {
    const t = readCsv("Data;Descrizione;Importo\n2026-11-01;Incasso fattura;1500,00\n2026-11-02;Treno;-45,50\n");
    const rows = checkRows(t, guessMapping(t.header), DEFAULT_OPTIONS, noContext);
    expect(rows[0]).toMatchObject({ skipped: true, warnings: ["income"] });
    expect(rows[1].draft).toMatchObject({ amount: 45.5 });
    expect(importableByDefault(rows[0])).toBe(false);
  });

  it("flags rows already recorded and rows repeated in the file", () => {
    const t = readCsv("Data;Descrizione;Importo\n01/11/2026;Affitto ufficio;2400\n02/11/2026;Cancelleria;50\n02/11/2026;Cancelleria;50\n");
    const rows = checkRows(t, guessMapping(t.header), DEFAULT_OPTIONS, {
      departments: [],
      existing: [{ expenseDate: new Date("2026-11-01T00:00:00Z"), amount: 2400, description: "affitto  ufficio", supplierName: null }],
    });
    expect(rows.map((r) => r.duplicate)).toEqual(["existing", null, "file"]);
    expect(rows.map(importableByDefault)).toEqual([false, true, false]);
  });

  it("reads month-first dates when asked, and defaults to day-first when unsure", () => {
    const t = readCsv("Date,Description,Amount\n03/04/2026,Taxi,20\n");
    const m = guessMapping(t.header);
    expect(checkRows(t, m, DEFAULT_OPTIONS, noContext)[0].draft!.expenseDate.toISOString().slice(0, 10)).toBe("2026-04-03");
    expect(
      checkRows(t, m, { ...DEFAULT_OPTIONS, dateOrder: "mdy" }, noContext)[0].draft!.expenseDate.toISOString().slice(0, 10),
    ).toBe("2026-03-04");
  });

  it("uses the defaults for columns that aren't mapped", () => {
    const t = readCsv("Data;Descrizione;Importo\n01/11/2026;Varie;10\n");
    const mapping: Mapping = { ...guessMapping(t.header) };
    const [row] = checkRows(t, mapping, { ...DEFAULT_OPTIONS, defaultCategory: "SUPPLIES", defaultStatus: "INVOICED" }, noContext);
    expect(row.draft).toMatchObject({ category: "SUPPLIES", status: "INVOICED", currency: "EUR", supplierName: null });
  });
});
