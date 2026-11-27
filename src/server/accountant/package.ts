import "server-only";
import type { Locale } from "@/i18n/config";
import { formatFor } from "@/i18n/format";
import { translatorFor } from "@/i18n/messages";
import { toCsv } from "@/lib/audit";
import { subscriptionCharges } from "@/server/forecast/rules";
import { openFile } from "@/server/invoices/storage";
import { db } from "@/server/lib/db";
import { periodBounds } from "@/server/reports/monthly";
import { round2 } from "@/server/services/spend";
import { zip, type ZipEntry } from "@/server/lib/zip";

// The month for the accountant, in one ZIP: every invoice file, the expenses
// and the software charges as spreadsheets (semicolon CSV, which Excel opens
// as columns in Italy), a summary by category, and a note saying what's in it.

const BOM = "﻿";
const csv = (rows: (string | number | null)[][]) => new TextEncoder().encode(BOM + toCsv(rows, ";"));
const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** Amounts as the spreadsheet's locale writes them: 1234,56 in Italian. */
const amount = (locale: Locale, n: number) => (locale === "it" ? n.toFixed(2).replace(".", ",") : n.toFixed(2));
const safe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").slice(0, 120);

async function bytesOf(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function accountantPackage(organizationId: string, period: string, locale: Locale) {
  const t = translatorFor(locale, "accountant");
  const tcat = translatorFor(locale, "expenseCategory");
  const tstatus = translatorFor(locale, "expenseStatus");
  const f = formatFor(locale);
  const { start, end } = periodBounds(period);

  const [org, expenses, subs, invoices] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true } }),
    db.expense.findMany({
      where: { organizationId, deletedAt: null, status: { not: "CANCELLED" }, expenseDate: { gte: start, lt: end } },
      include: { supplier: { select: { name: true, vatNumber: true } }, department: { select: { name: true } } },
      orderBy: { expenseDate: "asc" },
    }),
    db.saasSubscription.findMany({
      where: { organizationId, nextRenewalDate: { not: null } },
      select: { id: true, name: true, amount: true, currency: true, billingCycle: true, status: true, createdAt: true, cancelledAt: true, archivedAt: true, nextRenewalDate: true },
    }),
    db.invoice.findMany({
      where: { organizationId, OR: [{ invoiceDate: { gte: start, lt: end } }, { invoiceDate: null, createdAt: { gte: start, lt: end } }] },
      select: { id: true, fileName: true, fileUrl: true, fileData: true, invoiceDate: true, createdAt: true, amount: true, currency: true, extractedText: true, subscription: { select: { name: true } } },
      orderBy: { invoiceDate: "asc" },
    }),
  ]);

  const entries: ZipEntry[] = [];
  const stamp = new Date();

  // Expenses.
  entries.push({
    name: `${t("fileExpenses")}.csv`,
    date: stamp,
    data: csv([
      [t("colDate"), t("colDescription"), t("colSupplier"), t("colVat"), t("colInvoice"), t("colCategory"), t("colDepartment"), t("colAmount"), t("colVatAmount"), t("colCurrency"), t("colStatus"), t("colPaid")],
      ...expenses.map((e) => [
        ymd(e.expenseDate),
        e.description,
        e.supplier?.name ?? null,
        e.supplier?.vatNumber ?? null,
        e.invoiceNumber,
        tcat(e.category),
        e.department?.name ?? null,
        amount(locale, Number(e.amount)),
        e.vatAmount === null ? null : amount(locale, Number(e.vatAmount)),
        e.currency,
        e.status === "PAID" ? tstatus("PAID") : e.status === "PARTIALLY_PAID" ? tstatus("PARTIALLY_PAID") : e.status === "INVOICED" ? tstatus("INVOICED") : t("statusPlanned"),
        e.paidAt ? ymd(e.paidAt) : null,
      ]),
    ]),
  });

  // Software charges in the month.
  const charges = subs
    .flatMap((s) => subscriptionCharges({ ...s, amount: Number(s.amount) }, start, end).map((c) => ({ ...c, currency: s.currency })))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  entries.push({
    name: `${t("fileSubscriptions")}.csv`,
    date: stamp,
    data: csv([[t("colDate"), t("colSubscription"), t("colAmount"), t("colCurrency")], ...charges.map((c) => [ymd(c.date), c.name, amount(locale, c.amount), c.currency])]),
  });

  // Summary by category, per currency (never added together).
  const totals = new Map<string, { label: string; currency: string; total: number; vat: number; count: number }>();
  const bump = (label: string, currency: string, total: number, vat: number) => {
    const key = `${label}|${currency}`;
    const row = totals.get(key) ?? { label, currency, total: 0, vat: 0, count: 0 };
    row.total += total;
    row.vat += vat;
    row.count += 1;
    totals.set(key, row);
  };
  for (const e of expenses) bump(tcat(e.category), e.currency, Number(e.amount), Number(e.vatAmount ?? 0));
  for (const c of charges) bump(t("software"), c.currency, c.amount, 0);
  const summary = [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency) || b.total - a.total);
  entries.push({
    name: `${t("fileSummary")}.csv`,
    date: stamp,
    data: csv([
      [t("colCategory"), t("colCount"), t("colAmount"), t("colVatAmount"), t("colCurrency")],
      ...summary.map((r) => [r.label, r.count, amount(locale, round2(r.total)), amount(locale, round2(r.vat)), r.currency]),
    ]),
  });

  // The invoice files themselves.
  const used = new Set<string>();
  const missing: string[] = [];
  for (const inv of invoices) {
    const stream = await openFile(inv);
    if (!stream) {
      missing.push(inv.fileName);
      continue;
    }
    let name = `${t("folderInvoices")}/${ymd(inv.invoiceDate ?? inv.createdAt)}_${safe(inv.fileName)}`;
    for (let i = 2; used.has(name); i++) name = name.replace(/(\.[^.]+)?$/, `-${i}$1`);
    used.add(name);
    entries.push({ name, date: inv.invoiceDate ?? inv.createdAt, data: await bytesOf(stream) });
  }

  const readme = [
    t("readmeTitle", { org: org.name, month: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(start) }),
    "",
    t("readmeExpenses", { count: expenses.length }),
    t("readmeSubscriptions", { count: charges.length }),
    t("readmeInvoices", { count: invoices.length - missing.length }),
    t("readmeSummary"),
    ...(missing.length ? ["", t("readmeMissing", { names: missing.join(", ") })] : []),
    "",
    t("readmeFooter", { date: f.day(stamp, true) }),
  ].join("\r\n");
  // With the UTF-8 mark, so older Notepads don't garble accents and dashes.
  entries.unshift({ name: `${t("fileReadme")}.txt`, date: stamp, data: new TextEncoder().encode(BOM + readme) });

  return { bytes: zip(entries), fileName: `${safe(org.name).replace(/\s+/g, "-").toLowerCase()}-${period}-${t("fileSuffix")}.zip` };
}
