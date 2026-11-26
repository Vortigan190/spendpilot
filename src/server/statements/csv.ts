// Reads a bank or card statement exported as CSV. Pure, so every bank's
// quirks are unit-tested: separators, column names in a few languages,
// 1.234,56 against 1,234.56, and dd/mm against mm/dd.

export interface StatementRow {
  date: Date;
  description: string;
  /** What left the account, always positive. Credits and refunds are dropped. */
  amount: number;
}

export interface ParsedStatement {
  rows: StatementRow[];
  /** Lines we couldn't read: shown as a count, never silently swallowed. */
  skipped: number;
  currency: string | null;
}

const DATE_HEADERS = ["date", "transaction date", "posted date", "booking date", "data", "data operazione", "datum", "fecha"];
const DESC_HEADERS = ["description", "details", "merchant", "payee", "name", "memo", "reference", "descrizione", "causale", "beschreibung", "concepto"];
const AMOUNT_HEADERS = ["amount", "value", "importo", "betrag", "importe", "montant"];
const DEBIT_HEADERS = ["debit", "withdrawal", "paid out", "money out", "uscite", "dare", "addebito"];
const CREDIT_HEADERS = ["credit", "deposit", "paid in", "money in", "entrate", "avere", "accredito"];
const CURRENCY_HEADERS = ["currency", "ccy", "valuta", "währung", "divisa"];

const CURRENCY_SIGNS: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR" };

/** One CSV line into fields, honouring "quoted, fields" and "" escapes. */
export function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      out.push(field.trim());
      field = "";
    } else field += c;
  }
  out.push(field.trim());
  return out;
}

/** The separator used by most lines: comma, semicolon or tab. */
export function detectDelimiter(lines: string[]): string {
  const candidates = [",", ";", "\t", "|"];
  let best = ",";
  let bestScore = 0;
  for (const d of candidates) {
    const counts = lines.map((l) => splitCsvLine(l, d).length);
    const common = counts.filter((c) => c > 1 && c === counts[0]).length;
    const score = common * (counts[0] ?? 0);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

const norm = (s: string) => s.toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();

function findColumn(header: string[], names: string[]): number {
  const cells = header.map(norm);
  const exact = cells.findIndex((c) => names.includes(c));
  if (exact >= 0) return exact;
  return cells.findIndex((c) => c.length > 2 && names.some((n) => c.includes(n)));
}

/**
 * "1.234,56" vs "1,234.56": the last separator with exactly two digits after
 * it is the decimal point. "1.234" with no decimals is read as thousands.
 */
export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[\s ]/g, "").replace(/[A-Za-z$€£¥₹]/g, "");
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s) || s.includes("-");
  s = s.replace(/[()\-+]/g, "");
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  const decimalAt = Math.max(lastComma, lastDot);
  if (decimalAt >= 0 && s.length - decimalAt - 1 <= 2 && /^\d+$/.test(s.slice(decimalAt + 1))) {
    s = `${s.slice(0, decimalAt).replace(/[.,]/g, "")}.${s.slice(decimalAt + 1)}`;
  } else {
    s = s.replace(/[.,]/g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  gen: 0, mag: 4, giu: 5, lug: 6, ago: 7, set: 8, ott: 9, dic: 11,
};

/** `dayFirst` settles 03/04: the caller works it out from the whole column. */
export function parseStatementDate(raw: string, dayFirst: boolean): Date | null {
  const s = raw.trim();
  if (!s) return null;
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (iso) return utc(+iso[1], +iso[2] - 1, +iso[3]);

  const named = /^(\d{1,2})[\s-]*([A-Za-zàèéìòù]{3,})[\s-]*(\d{2,4})$/.exec(s);
  if (named) {
    const m = MONTHS[named[2].slice(0, 3).toLowerCase()];
    if (m === undefined) return null;
    return utc(year(+named[3]), m, +named[1]);
  }

  const numeric = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (numeric) {
    const a = +numeric[1];
    const b = +numeric[2];
    const [day, month] = dayFirst || a > 12 ? [a, b] : [b, a];
    return utc(year(+numeric[3]), month - 1, day);
  }
  return null;
}

const year = (y: number) => (y < 100 ? 2000 + y : y);

function utc(y: number, m: number, d: number): Date | null {
  if (m < 0 || m > 11 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m, d, 12));
  return date.getUTCMonth() === m && date.getUTCDate() === d ? date : null;
}

/**
 * True when a date column reads as dd/mm (some day is above 12). With nothing
 * to go on it returns `fallback`: statements use the US order most exports use,
 * the expense import the Italian one.
 */
export function isDayFirst(values: string[], fallback = false): boolean {
  let dayFirst = 0;
  let monthFirst = 0;
  for (const v of values) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]/.exec(v.trim());
    if (!m) continue;
    if (+m[1] > 12) dayFirst++;
    else if (+m[2] > 12) monthFirst++;
  }
  if (dayFirst || monthFirst) return dayFirst > monthFirst;
  return fallback;
}

export function parseStatementCsv(text: string): ParsedStatement {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length);
  if (lines.length < 2) return { rows: [], skipped: 0, currency: null };

  const delimiter = detectDelimiter(lines.slice(0, 20));
  const table = lines.map((l) => splitCsvLine(l, delimiter));
  // Some banks print a title or account summary above the real header.
  const headerIndex = table.findIndex((r) => findColumn(r, DATE_HEADERS) >= 0 && r.length >= 2);
  if (headerIndex < 0) return { rows: [], skipped: lines.length, currency: null };

  const header = table[headerIndex];
  const body = table.slice(headerIndex + 1).filter((r) => r.some((c) => c.length));
  const dateAt = findColumn(header, DATE_HEADERS);
  const descAt = findColumn(header, DESC_HEADERS);
  const amountAt = findColumn(header, AMOUNT_HEADERS);
  const debitAt = findColumn(header, DEBIT_HEADERS);
  const creditAt = findColumn(header, CREDIT_HEADERS);
  const currencyAt = findColumn(header, CURRENCY_HEADERS);
  if (descAt < 0 || (amountAt < 0 && debitAt < 0)) return { rows: [], skipped: body.length, currency: null };

  const dayFirst = isDayFirst(body.map((r) => r[dateAt] ?? ""));
  const rows: StatementRow[] = [];
  const currencies = new Map<string, number>();
  let skipped = 0;

  for (const r of body) {
    const date = parseStatementDate(r[dateAt] ?? "", dayFirst);
    const description = (r[descAt] ?? "").trim();
    if (!date || !description) {
      skipped++;
      continue;
    }

    // Charges are negative in an Amount column, or positive in a Debit one.
    let charge: number | null = null;
    if (debitAt >= 0 && (r[debitAt] ?? "").trim()) charge = Math.abs(parseAmount(r[debitAt]) ?? 0) || null;
    else if (creditAt >= 0 && (r[creditAt] ?? "").trim()) charge = null; // money in
    else if (amountAt >= 0) {
      const value = parseAmount(r[amountAt] ?? "");
      charge = value !== null && value < 0 ? Math.abs(value) : null;
    }
    if (charge === null || charge <= 0) {
      if (!(debitAt >= 0 || amountAt >= 0)) skipped++;
      continue;
    }

    const raw = currencyAt >= 0 ? (r[currencyAt] ?? "").trim().toUpperCase() : "";
    const fromColumn = /^[A-Z]{3}$/.test(raw) ? raw : null;
    const fromSign = Object.entries(CURRENCY_SIGNS).find(([sign]) => (r[amountAt] ?? "").includes(sign))?.[1] ?? null;
    const currency = fromColumn ?? fromSign;
    if (currency) currencies.set(currency, (currencies.get(currency) ?? 0) + 1);

    rows.push({ date, description, amount: charge });
  }

  const currency = [...currencies.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { rows, skipped, currency };
}
