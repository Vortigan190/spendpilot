// CSV import of expenses: read the file, match its columns to expense fields,
// turn each row into an expense or say what's wrong with it. Pure, so it is
// unit-tested and the page can show exactly what the import will do.
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, type ExpenseCategory, type ExpenseStatus } from "@/server/expenses/rules";
import { detectDelimiter, isDayFirst, parseAmount, parseStatementDate } from "@/server/statements/csv";
import { nameKey } from "@/server/suppliers/rules";

export const MAX_IMPORT_ROWS = 5000;

export const IMPORT_FIELDS = [
  "date",
  "description",
  "amount",
  "supplier",
  "category",
  "department",
  "vat",
  "status",
  "dueDate",
  "invoiceNumber",
  "currency",
  "notes",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export const REQUIRED_FIELDS: ImportField[] = ["date", "description", "amount"];

/** Column index per field; null = not imported. */
export type Mapping = Record<ImportField, number | null>;

export interface ImportOptions {
  /** "auto" reads the date column: a day above 12 settles it, otherwise day first (Italian). */
  dateOrder: "auto" | "dmy" | "mdy";
  /** "auto": when the amount column has both signs, negatives are expenses and positives income (skipped). */
  signs: "auto" | "abs" | "negativeOnly";
  defaultCategory: ExpenseCategory;
  defaultStatus: ExpenseStatus;
  defaultCurrency: string;
}

export const DEFAULT_OPTIONS: ImportOptions = {
  dateOrder: "auto",
  signs: "auto",
  defaultCategory: "OTHER",
  defaultStatus: "PAID",
  defaultCurrency: "EUR",
};

export interface CsvTable {
  delimiter: string;
  header: string[];
  rows: string[][];
  /** Rows past MAX_IMPORT_ROWS, left out. */
  truncated: number;
}

/**
 * The whole file into cells: quoted fields may hold the separator, quotes ("")
 * and line breaks. The first non-empty row is the header.
 */
export function readCsv(text: string): CsvTable {
  const clean = text.replace(/^﻿/, "");
  const firstLines = clean.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  const delimiter = detectDelimiter(firstLines);
  const all: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(field.trim());
      field = "";
      if (row.some((cell) => cell !== "")) all.push(row);
      row = [];
    } else field += c;
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) all.push(row);

  const [header = [], ...rows] = all;
  return {
    delimiter,
    header,
    rows: rows.slice(0, MAX_IMPORT_ROWS),
    truncated: Math.max(0, rows.length - MAX_IMPORT_ROWS),
  };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[_\-./]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Header names (Italian and English) each field is recognised by, most specific first. */
const HEADER_NAMES: Record<ImportField, string[]> = {
  date: ["data spesa", "data documento", "data", "date", "expense date", "data operazione", "giorno"],
  description: ["descrizione", "description", "causale", "oggetto", "dettaglio", "voce", "spesa", "item", "memo"],
  amount: ["importo totale", "totale", "importo", "amount", "total", "importo lordo", "lordo", "gross", "valore", "costo"],
  supplier: ["fornitore", "supplier", "vendor", "ragione sociale", "beneficiario", "payee", "merchant", "esercente"],
  category: ["categoria", "category", "tipologia", "tipo spesa", "conto"],
  department: ["reparto", "department", "centro di costo", "cost center", "ufficio", "team"],
  vat: ["iva", "vat", "imposta", "tax", "di cui iva"],
  status: ["stato", "status", "pagamento", "pagata", "paid"],
  dueDate: ["scadenza", "data scadenza", "due date", "due"],
  invoiceNumber: ["numero fattura", "n fattura", "fattura", "invoice number", "invoice", "documento", "numero documento", "n documento"],
  currency: ["valuta", "currency", "divisa"],
  notes: ["note", "notes", "commento", "comment"],
};

/** A first guess at which column holds what, from the header names. Each column is used once. */
export function guessMapping(header: string[]): Mapping {
  const cells = header.map(norm);
  const used = new Set<number>();
  const mapping = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, null])) as Mapping;
  // Two passes: exact names first, then names contained in a header.
  for (const exact of [true, false]) {
    for (const field of IMPORT_FIELDS) {
      if (mapping[field] !== null) continue;
      for (const name of HEADER_NAMES[field]) {
        const at = cells.findIndex((c, i) => !used.has(i) && (exact ? c === name : c.length > 2 && c.includes(name)));
        if (at >= 0) {
          mapping[field] = at;
          used.add(at);
          break;
        }
      }
    }
  }
  // "Data scadenza" contains "data": keep the due date out of the date field.
  if (mapping.date !== null && mapping.dueDate === null && /scadenza|due/.test(cells[mapping.date])) {
    mapping.dueDate = mapping.date;
    mapping.date = null;
  }
  return mapping;
}

/** Words that name each category, in both languages. */
const CATEGORY_WORDS: Record<ExpenseCategory, string[]> = {
  RENT: ["affitto", "affitti", "locazione", "canone", "rent", "lease", "noleggio sede"],
  UTILITIES: ["utenze", "utenza", "bolletta", "bollette", "luce", "gas", "acqua", "energia", "elettricita", "telefono", "telefonia", "internet", "utilities", "electricity", "water", "phone"],
  TRAVEL: ["viaggi", "viaggio", "trasferte", "trasferta", "treno", "aereo", "volo", "taxi", "hotel", "albergo", "carburante", "benzina", "pedaggi", "parcheggio", "travel", "flight", "train", "fuel", "mileage"],
  MEALS: ["pasti", "pasto", "ristorante", "ristoranti", "pranzo", "cena", "bar", "rappresentanza", "meals", "restaurant", "lunch", "dinner", "food"],
  SUPPLIES: ["materiali", "materiale", "cancelleria", "consumo", "consumabili", "supplies", "stationery", "office supplies"],
  EQUIPMENT: ["attrezzatura", "attrezzature", "hardware", "computer", "macchinari", "arredi", "mobili", "equipment", "furniture"],
  SERVICES: ["servizi", "servizio", "consulenze", "consulenza", "commercialista", "avvocato", "legale", "notaio", "professionisti", "services", "consulting", "professional", "legal", "accounting"],
  MARKETING: ["marketing", "pubblicita", "advertising", "ads", "fiera", "fiere", "sponsorizzazione", "promozione"],
  INSURANCE: ["assicurazioni", "assicurazione", "polizza", "insurance"],
  TAXES: ["tasse", "tassa", "imposte", "imposta", "tributi", "f24", "diritti", "bolli", "taxes", "fees", "duties"],
  PAYROLL: ["personale", "stipendi", "stipendio", "salari", "collaboratori", "payroll", "salaries", "staff", "wages"],
  OTHER: ["altro", "altre", "varie", "other", "misc", "miscellaneous"],
};

/** A category from free text ("Utenze", "Electricity", "UTILITIES"), or null. */
export function matchCategory(raw: string): ExpenseCategory | null {
  const s = norm(raw);
  if (!s) return null;
  const upper = raw.trim().toUpperCase();
  if ((EXPENSE_CATEGORIES as readonly string[]).includes(upper)) return upper as ExpenseCategory;
  const words = s.split(" ");
  for (const c of EXPENSE_CATEGORIES) {
    if (CATEGORY_WORDS[c].some((w) => s === w || words.includes(w) || (w.includes(" ") && s.includes(w)))) return c;
  }
  return null;
}

const STATUS_WORDS: Record<ExpenseStatus, string[]> = {
  PAID: ["pagata", "pagato", "pagate", "saldata", "saldato", "paid", "si", "yes", "x"],
  INVOICED: ["fatturata", "fatturato", "da pagare", "aperta", "aperto", "non pagata", "non pagato", "invoiced", "unpaid", "open", "due", "no"],
  PARTIALLY_PAID: ["parziale", "pagata in parte", "acconto", "partial", "partially paid"],
  PLANNED: ["prevista", "previsto", "pianificata", "planned", "budgeted"],
  CANCELLED: ["annullata", "annullato", "stornata", "cancelled", "canceled", "void"],
};

export function matchStatus(raw: string): ExpenseStatus | null {
  const s = norm(raw);
  if (!s) return null;
  const upper = raw.trim().toUpperCase();
  if ((EXPENSE_STATUSES as readonly string[]).includes(upper)) return upper as ExpenseStatus;
  for (const st of EXPENSE_STATUSES) if (STATUS_WORDS[st].includes(s)) return st;
  return null;
}

/** What a row will become. Dates are calendar days at UTC midnight. */
export interface ExpenseDraft {
  expenseDate: Date;
  description: string;
  amount: number;
  currency: string;
  supplierName: string | null;
  category: ExpenseCategory;
  departmentId: string | null;
  vatAmount: number | null;
  status: ExpenseStatus;
  dueDate: Date | null;
  invoiceNumber: string | null;
  notes: string | null;
}

export type RowError = "noDate" | "badDate" | "noDescription" | "noAmount" | "badAmount" | "zeroAmount";
export type RowWarning =
  | "income"
  | "categoryUnknown"
  | "departmentUnknown"
  | "statusUnknown"
  | "vatDropped"
  | "dueDateDropped"
  | "currencyDropped";

export interface RowResult {
  /** Line in the file, header = 1. */
  line: number;
  draft: ExpenseDraft | null;
  errors: RowError[];
  warnings: RowWarning[];
  /** Same day, amount and description (or supplier) as an expense already there, or an earlier row. */
  duplicate: "existing" | "file" | null;
  /** Skipped on purpose (income in a mixed file): not an error. */
  skipped: boolean;
}

export interface ExistingExpense {
  expenseDate: Date;
  amount: number;
  description: string;
  supplierName: string | null;
}

const toDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const cents = (n: number) => Math.round(n * 100);
const dupKeys = (d: { expenseDate: Date; amount: number; description: string; supplierName: string | null }) => {
  const base = `${ymd(d.expenseDate)}|${cents(d.amount)}`;
  const keys = [`${base}|d:${nameKey(d.description)}`];
  if (d.supplierName) keys.push(`${base}|s:${nameKey(d.supplierName)}`);
  return keys;
};

/** Whether the amount column holds both signs (a bank-style export with income and outgoings). */
export function hasBothSigns(table: CsvTable, column: number | null): boolean {
  if (column === null) return false;
  let pos = false;
  let neg = false;
  for (const r of table.rows) {
    const n = parseAmount(r[column] ?? "");
    if (n === null) continue;
    if (n > 0) pos = true;
    if (n < 0) neg = true;
    if (pos && neg) return true;
  }
  return false;
}

/** Every row checked and turned into a draft, ready to show or to import. */
export function checkRows(
  table: CsvTable,
  mapping: Mapping,
  options: ImportOptions,
  context: { departments: { id: string; name: string }[]; existing: ExistingExpense[] },
): RowResult[] {
  const cell = (row: string[], f: ImportField) => (mapping[f] === null ? "" : (row[mapping[f]!] ?? "").trim());
  const dayFirstFor = (field: "date" | "dueDate") =>
    options.dateOrder === "dmy"
      ? true
      : options.dateOrder === "mdy"
        ? false
        : isDayFirst(
            table.rows.map((r) => cell(r, field)),
            true,
          );
  const dayFirst = dayFirstFor("date");
  const dueDayFirst = dayFirstFor("dueDate");
  const negativeOnly = options.signs === "negativeOnly" || (options.signs === "auto" && hasBothSigns(table, mapping.amount));
  const departments = new Map(context.departments.map((d) => [norm(d.name), d.id]));
  const seen = new Set<string>();
  const existing = new Set(context.existing.flatMap(dupKeys));

  return table.rows.map((row, i) => {
    const errors: RowError[] = [];
    const warnings: RowWarning[] = [];
    let skipped = false;

    const rawDate = cell(row, "date");
    const date = rawDate ? parseStatementDate(rawDate, dayFirst) : null;
    if (!rawDate) errors.push("noDate");
    else if (!date) errors.push("badDate");

    const description = cell(row, "description");
    if (!description) errors.push("noDescription");

    const rawAmount = cell(row, "amount");
    let amount = rawAmount ? parseAmount(rawAmount) : null;
    if (!rawAmount) errors.push("noAmount");
    else if (amount === null) errors.push("badAmount");
    else if (amount === 0) errors.push("zeroAmount");
    else if (negativeOnly && amount > 0) {
      skipped = true;
      warnings.push("income");
    } else amount = Math.abs(amount);

    const rawCategory = cell(row, "category");
    let category = options.defaultCategory;
    if (rawCategory) {
      const c = matchCategory(rawCategory);
      if (c) category = c;
      else warnings.push("categoryUnknown");
    }

    const rawDepartment = cell(row, "department");
    let departmentId: string | null = null;
    if (rawDepartment) {
      departmentId = departments.get(norm(rawDepartment)) ?? null;
      if (!departmentId) warnings.push("departmentUnknown");
    }

    const rawStatus = cell(row, "status");
    let status = options.defaultStatus;
    if (rawStatus) {
      const st = matchStatus(rawStatus);
      if (st) status = st;
      else warnings.push("statusUnknown");
    }

    let vatAmount: number | null = null;
    const rawVat = cell(row, "vat");
    if (rawVat) {
      const v = parseAmount(rawVat);
      if (v === null || amount === null || Math.abs(v) > Math.abs(amount)) warnings.push("vatDropped");
      else vatAmount = Math.abs(v);
    }

    let dueDate: Date | null = null;
    const rawDue = cell(row, "dueDate");
    if (rawDue) {
      const d = parseStatementDate(rawDue, dueDayFirst);
      if (d) dueDate = toDay(d);
      else warnings.push("dueDateDropped");
    }

    let currency = options.defaultCurrency;
    const rawCurrency = cell(row, "currency").toUpperCase();
    if (rawCurrency) {
      if (/^[A-Z]{3}$/.test(rawCurrency)) currency = rawCurrency;
      else if (rawCurrency === "€") currency = "EUR";
      else warnings.push("currencyDropped");
    }

    const draft: ExpenseDraft | null =
      errors.length || amount === null || !date
        ? null
        : {
            expenseDate: toDay(date),
            description: description.slice(0, 200),
            amount: Math.round(Math.abs(amount) * 100) / 100,
            currency,
            supplierName: cell(row, "supplier").slice(0, 120) || null,
            category,
            departmentId,
            vatAmount,
            status,
            dueDate: status === "PAID" ? null : dueDate,
            invoiceNumber: cell(row, "invoiceNumber").slice(0, 60) || null,
            notes: cell(row, "notes").slice(0, 2000) || null,
          };

    let duplicate: RowResult["duplicate"] = null;
    if (draft && !skipped) {
      const keys = dupKeys(draft);
      if (keys.some((k) => existing.has(k))) duplicate = "existing";
      else if (keys.some((k) => seen.has(k))) duplicate = "file";
      for (const k of keys) seen.add(k);
    }
    return { line: i + 2, draft, errors, warnings, duplicate, skipped };
  });
}

/** Rows that will be imported unless unticked: valid, not income, not duplicates. */
export const importableByDefault = (r: RowResult) => !!r.draft && !r.skipped && !r.duplicate;

/** Rows that can be imported at all (a duplicate can, if ticked on purpose). */
export const importable = (r: RowResult) => !!r.draft && !r.skipped;
