// Demo expenses for Acme Corp: a realistic mix of rent, bills, travel and
// invoices over the last three months, some still to pay and one overdue.
// Creates their suppliers, three departments, three budgets, three contracts and four quotes too.
// Used by seed.ts, and by scripts/seed-demo-expenses.ts for an existing demo DB.
import type { PrismaClient } from "../src/generated/prisma/client";

type Demo = {
  description: string;
  supplierName?: string;
  category: "RENT" | "UTILITIES" | "TRAVEL" | "MEALS" | "SUPPLIES" | "EQUIPMENT" | "SERVICES" | "MARKETING" | "INSURANCE" | "TAXES";
  type?: "ONE_TIME" | "PURCHASE" | "OPERATIONAL" | "REIMBURSEMENT";
  amount: number;
  vat?: number;
  /** Days from today (negative = past). */
  on: number;
  due?: number;
  status: "PLANNED" | "INVOICED" | "PAID";
  method?: "BANK_TRANSFER" | "CREDIT_CARD" | "DEBIT_CARD" | "CASH";
  invoice?: string;
  employee?: string;
};

const DEMO: Demo[] = [
  // This month
  { description: "Affitto ufficio", supplierName: "Immobiliare Navigli", category: "RENT", type: "OPERATIONAL", amount: 2400, vat: 432.79, on: -10, status: "PAID", method: "BANK_TRANSFER", invoice: "FT-2026-112" },
  { description: "Energia elettrica", supplierName: "Enel Energia", category: "UTILITIES", type: "OPERATIONAL", amount: 318.4, vat: 57.42, on: -8, due: -2, status: "INVOICED", invoice: "E-889301" },
  { description: "Fibra internet", supplierName: "Fastweb", category: "UTILITIES", type: "OPERATIONAL", amount: 59.9, vat: 10.8, on: -6, status: "PAID", method: "DEBIT_CARD" },
  { description: "Treno Milano–Roma, visita cliente", supplierName: "Trenitalia", category: "TRAVEL", type: "REIMBURSEMENT", amount: 186, on: -5, status: "PAID", method: "CREDIT_CARD", employee: "Sam Patel" },
  { description: "Commercialista, compenso trimestrale", supplierName: "Studio Bianchi", category: "SERVICES", amount: 1220, vat: 220, on: -3, due: 12, status: "INVOICED", invoice: "23/2026" },
  { description: "Due monitor", supplierName: "Amazon Business", category: "EQUIPMENT", type: "PURCHASE", amount: 489.98, vat: 88.36, on: -2, status: "PAID", method: "CREDIT_CARD" },
  { description: "Cena del team", category: "MEALS", amount: 312, on: -1, status: "PAID", method: "CREDIT_CARD" },
  { description: "Stand in fiera", supplierName: "Fiera Milano", category: "MARKETING", amount: 3500, vat: 631.15, on: 6, due: 20, status: "PLANNED" },
  // Last month
  { description: "Affitto ufficio", supplierName: "Immobiliare Navigli", category: "RENT", type: "OPERATIONAL", amount: 2400, vat: 432.79, on: -40, status: "PAID", method: "BANK_TRANSFER", invoice: "FT-2026-098" },
  { description: "Energia elettrica", supplierName: "Enel Energia", category: "UTILITIES", type: "OPERATIONAL", amount: 274.1, vat: 49.43, on: -38, status: "PAID", method: "BANK_TRANSFER" },
  { description: "Cancelleria", supplierName: "Buffetti", category: "SUPPLIES", type: "PURCHASE", amount: 96.5, vat: 17.4, on: -33, status: "PAID", method: "CASH" },
  { description: "Assicurazione aziendale", supplierName: "Generali", category: "INSURANCE", amount: 860, on: -30, status: "PAID", method: "BANK_TRANSFER" },
  // Two months ago
  { description: "Affitto ufficio", supplierName: "Immobiliare Navigli", category: "RENT", type: "OPERATIONAL", amount: 2400, vat: 432.79, on: -71, status: "PAID", method: "BANK_TRANSFER" },
  { description: "Diritto camerale", supplierName: "CCIAA Milano", category: "TAXES", amount: 120, on: -65, status: "PAID", method: "BANK_TRANSFER" },
];

const asDay = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};

/** Fictional suppliers get made-up (but well-formed) VAT numbers; real companies none. */
const SUPPLIER_DETAILS: Record<string, { vatNumber?: string; legalName?: string; email?: string; defaultCategory?: Demo["category"] }> = {
  "Immobiliare Navigli": { legalName: "Immobiliare Navigli S.r.l.", vatNumber: "IT12345678903", email: "amministrazione@navigli.example", defaultCategory: "RENT" },
  "Studio Bianchi": { legalName: "Studio Bianchi Commercialisti Associati", vatNumber: "IT02112345679", defaultCategory: "SERVICES" },
  "Enel Energia": { defaultCategory: "UTILITIES" },
  Fastweb: { defaultCategory: "UTILITIES" },
};

/** Expense category → department, for the demo. */
const DEPARTMENT_OF: Partial<Record<Demo["category"], string>> = {
  RENT: "Amministrazione",
  UTILITIES: "Amministrazione",
  SERVICES: "Amministrazione",
  INSURANCE: "Amministrazione",
  TAXES: "Amministrazione",
  TRAVEL: "Commerciale",
  MARKETING: "Commerciale",
  MEALS: "Commerciale",
  EQUIPMENT: "Operazioni",
  SUPPLIES: "Operazioni",
};

export async function seedDemoExpenses(db: PrismaClient, organizationId: string, createdById: string | null) {
  const names = [...new Set(DEMO.map((x) => x.supplierName).filter((n): n is string => !!n))];
  const supplierId = new Map<string, string>();
  for (const name of names) {
    const s = await db.supplier.create({ data: { organizationId, name, ...SUPPLIER_DETAILS[name] }, select: { id: true } });
    supplierId.set(name, s.id);
  }
  const departmentId = new Map<string, string>();
  for (const name of new Set(Object.values(DEPARTMENT_OF))) {
    const d = await db.department.create({ data: { organizationId, name: name! }, select: { id: true } });
    departmentId.set(name!, d.id);
  }

  await db.expense.createMany({
    data: DEMO.map((x) => ({
      organizationId,
      createdById,
      description: x.description,
      supplierId: x.supplierName ? supplierId.get(x.supplierName)! : null,
      departmentId: DEPARTMENT_OF[x.category] ? departmentId.get(DEPARTMENT_OF[x.category]!)! : null,
      category: x.category,
      type: x.type ?? "ONE_TIME",
      amount: x.amount,
      vatAmount: x.vat ?? null,
      currency: "EUR",
      expenseDate: asDay(x.on),
      dueDate: x.due === undefined ? null : asDay(x.due),
      paidAt: x.status === "PAID" ? asDay(x.on) : null,
      status: x.status,
      paymentMethod: x.method ?? null,
      invoiceNumber: x.invoice ?? null,
      employeeName: x.employee ?? null,
    })),
  });
  // Three budgets showing the three states: on track, near the limit, heading over.
  await db.budget.createMany({
    data: [
      { organizationId, name: "Spesa totale", scope: "ALL", period: "MONTHLY", amount: 12000, currency: "EUR", warnAt: 80 },
      { organizationId, name: "Marketing", scope: "CATEGORY", category: "MARKETING", period: "QUARTERLY", amount: 3000, currency: "EUR", warnAt: 80 },
      {
        organizationId,
        name: "Reparto Commerciale",
        scope: "DEPARTMENT",
        departmentId: departmentId.get("Commerciale")!,
        period: "MONTHLY",
        amount: 600,
        currency: "EUR",
        warnAt: 75,
      },
    ],
  });
  await seedContractsAndQuotes(db, organizationId, supplierId);
  return DEMO.length;
}

/** Three contracts and four quotes, picked to show each state on the page. */
async function seedContractsAndQuotes(db: PrismaClient, organizationId: string, supplierId: Map<string, string>) {
  const supplier = async (name: string) => {
    if (!supplierId.has(name)) {
      const s = await db.supplier.create({ data: { organizationId, name }, select: { id: true } });
      supplierId.set(name, s.id);
    }
    return supplierId.get(name)!;
  };
  const contracts = [
    // Renews by itself; the notice deadline already passed this year.
    { title: "Affitto ufficio", supplier: "Immobiliare Navigli", category: "RENT", amount: 2400, billing: "MONTHLY", start: -1060, end: 34, autoRenew: true, renewalMonths: 12, noticeDays: 180, reference: "LOC-2024-03" },
    // Renews by itself, decision due within 30 days.
    { title: "Fibra e centralino", supplier: "Fastweb", category: "UTILITIES", amount: 59.9, billing: "MONTHLY", start: -320, end: 45, autoRenew: true, renewalMonths: 12, noticeDays: 30 },
    // Ends soon and won't renew.
    { title: "Consulenza fiscale annuale", supplier: "Studio Bianchi", category: "SERVICES", amount: 4800, billing: "YEARLY", start: -345, end: 20, autoRenew: false, renewalMonths: 12, noticeDays: 0 },
  ] as const;
  for (const c of contracts) {
    await db.contract.create({
      data: {
        organizationId,
        title: c.title,
        supplierId: await supplier(c.supplier),
        category: c.category,
        amount: c.amount,
        billing: c.billing,
        startDate: asDay(c.start),
        endDate: asDay(c.end),
        autoRenew: c.autoRenew,
        renewalMonths: c.renewalMonths,
        noticeDays: c.noticeDays,
        reference: "reference" in c ? c.reference : null,
      },
    });
  }
  const quotes = [
    { title: "2000 brochure per la fiera", request: "Brochure fiera", supplier: "Tipografia Rossi", amount: 620, quoteDate: -9, validUntil: 21, category: "MARKETING" },
    { title: "2000 brochure per la fiera", request: "Brochure fiera", supplier: "Tipografia Bianchi", amount: 540, quoteDate: -7, validUntil: 23, category: "MARKETING" },
    { title: "2000 brochure per la fiera", request: "Brochure fiera", supplier: "Stampa Veloce", amount: 495, quoteDate: -30, validUntil: -3, category: "MARKETING" },
    { title: "Notebook per il nuovo assunto", request: null, supplier: "Amazon Business", amount: 1249, quoteDate: -2, validUntil: 12, category: "EQUIPMENT" },
  ] as const;
  for (const q of quotes) {
    await db.quote.create({
      data: {
        organizationId,
        title: q.title,
        request: q.request,
        supplierId: await supplier(q.supplier),
        category: q.category,
        amount: q.amount,
        quoteDate: asDay(q.quoteDate),
        validUntil: asDay(q.validUntil),
      },
    });
  }
}
