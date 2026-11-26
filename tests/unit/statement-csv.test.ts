import { describe, expect, it } from "vitest";
import { detectDelimiter, parseAmount, parseStatementCsv, parseStatementDate, splitCsvLine } from "@/server/statements/csv";

const ymd = (d: Date) => d.toISOString().slice(0, 10);

describe("splitCsvLine", () => {
  it("keeps quoted separators inside the field", () => {
    expect(splitCsvLine('2026-01-05,"SLACK, INC.",-12.50', ",")).toEqual(["2026-01-05", "SLACK, INC.", "-12.50"]);
    expect(splitCsvLine('a,"say ""hi""",b', ",")).toEqual(["a", 'say "hi"', "b"]);
  });
});

describe("detectDelimiter", () => {
  it("picks the separator the file actually uses", () => {
    expect(detectDelimiter(["Date;Description;Amount", "2026-01-05;SLACK;-12,50"])).toBe(";");
    expect(detectDelimiter(["Date,Description,Amount", "2026-01-05,SLACK,-12.50"])).toBe(",");
    expect(detectDelimiter(["Date\tDescription\tAmount", "2026-01-05\tSLACK\t-12.50"])).toBe("\t");
  });
});

describe("parseAmount", () => {
  it("reads both decimal conventions", () => {
    expect(parseAmount("-12.50")).toBe(-12.5);
    expect(parseAmount("-12,50")).toBe(-12.5);
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("1,234.56")).toBe(1234.56);
    expect(parseAmount("1.234")).toBe(1234); // thousands, not 1.234
  });

  it("reads the ways banks write a negative, and currency signs", () => {
    expect(parseAmount("(12.50)")).toBe(-12.5);
    expect(parseAmount("$ -12.50")).toBe(-12.5);
    expect(parseAmount("-€1.000,00")).toBe(-1000);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("n/a")).toBeNull();
  });
});

describe("parseStatementDate", () => {
  it("reads ISO, named months and both numeric orders", () => {
    expect(ymd(parseStatementDate("2026-03-04", false)!)).toBe("2026-03-04");
    expect(ymd(parseStatementDate("04/03/2026", true)!)).toBe("2026-03-04");
    expect(ymd(parseStatementDate("03/04/2026", false)!)).toBe("2026-03-04");
    expect(ymd(parseStatementDate("4 Mar 2026", false)!)).toBe("2026-03-04");
    expect(ymd(parseStatementDate("04/03/26", true)!)).toBe("2026-03-04");
  });

  it("refuses nonsense instead of inventing a date", () => {
    expect(parseStatementDate("", false)).toBeNull();
    expect(parseStatementDate("32/01/2026", true)).toBeNull();
    expect(parseStatementDate("Opening balance", false)).toBeNull();
  });
});

describe("parseStatementCsv", () => {
  it("reads a plain export and keeps only money going out", () => {
    const out = parseStatementCsv(
      [
        "Date,Description,Amount,Currency",
        "2026-01-05,SLACK TECHNOLOGIES,-12.50,USD",
        "2026-01-06,Salary,3000.00,USD",
        "2026-01-07,FIGMA MONTHLY,-45.00,USD",
      ].join("\n"),
    );
    expect(out.rows.map((r) => r.description)).toEqual(["SLACK TECHNOLOGIES", "FIGMA MONTHLY"]);
    expect(out.rows[0].amount).toBe(12.5);
    expect(out.currency).toBe("USD");
  });

  it("reads a European export: semicolons, commas as decimals, dd/mm", () => {
    const out = parseStatementCsv(
      ["Data;Descrizione;Importo", "05/01/2026;NOTION LABS;-8,00", "13/02/2026;Bonifico;1.000,00"].join("\n"),
    );
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0].amount).toBe(8);
    expect(ymd(out.rows[0].date)).toBe("2026-01-05");
  });

  it("reads separate debit and credit columns", () => {
    const out = parseStatementCsv(
      ["Date,Details,Debit,Credit", "2026-01-05,ZOOM.US,15.99,", "2026-01-09,Refund,,15.99"].join("\n"),
    );
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0].amount).toBe(15.99);
  });

  it("skips the preamble some banks print above the header", () => {
    const out = parseStatementCsv(
      ["Account statement", "IBAN IT60X0542811101000000123456", "", "Date,Description,Amount", "2026-01-05,FIGMA,-45.00"].join("\n"),
    );
    expect(out.rows).toHaveLength(1);
  });

  it("counts the lines it couldn't read instead of hiding them", () => {
    const out = parseStatementCsv(
      ["Date,Description,Amount", "2026-01-05,SLACK,-12.50", "not a date,SOMETHING,-5.00", ",,"].join("\n"),
    );
    expect(out.rows).toHaveLength(1);
    expect(out.skipped).toBe(1);
  });

  it("returns nothing, not a guess, when the file isn't a statement", () => {
    expect(parseStatementCsv("hello world").rows).toEqual([]);
    expect(parseStatementCsv("Name,Email\nSam,sam@acme.test").rows).toEqual([]);
  });
});
