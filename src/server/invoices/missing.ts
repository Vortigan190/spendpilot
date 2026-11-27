// Subscriptions charged without an invoice on file. Finance can't close the
// month on a card charge alone, and the invoice usually sits behind a vendor
// login that only one person has. Asked only for tools whose invoices are
// already kept here. Pure: the same subscriptions, invoices and date always
// give the same answer.
import { addMonths } from "date-fns";
import { formatDate, formatMoney } from "@/lib/formatters";
import { date, money } from "@/server/alerts/copy";
import type { AlertSub, PlannedAlert } from "@/server/alerts/plan";
import { isCountedAt, startOfDay } from "@/server/services/spend";
import type { BillingCycle } from "@/types";

/** Days after the charge before we ask: vendors take a few days to send the invoice. */
export const GRACE_DAYS = 5;
/** Charges older than this are left alone: by then it's the accountant's job, not an alert's. */
export const LOOKBACK_DAYS = 60;
/** An invoice dated this long before the charge still counts (some bill in advance). */
const EARLY_DAYS = 20;

const DAY = 86_400_000;
const CYCLE_MONTHS: Partial<Record<BillingCycle, number>> = { MONTHLY: 1, QUARTERLY: 3, SEMI_ANNUAL: 6, ANNUAL: 12 };

export type InvoiceSub = AlertSub & { lastPaymentDate: Date | null };

export interface InvoiceOnFile {
  subscriptionId: string | null;
  invoiceDate: Date | null;
  createdAt: Date;
}

/** The most recent charge on or before today: the stored payment date, or one cycle before the next renewal. */
export function lastCharge(s: Pick<InvoiceSub, "lastPaymentDate" | "nextRenewalDate" | "billingCycle">, now: Date = new Date()): Date | null {
  const today = startOfDay(now);
  const stored = s.lastPaymentDate && s.lastPaymentDate <= now ? startOfDay(s.lastPaymentDate) : null;
  const step = CYCLE_MONTHS[s.billingCycle];
  const fromRenewal = step && s.nextRenewalDate ? startOfDay(addMonths(s.nextRenewalDate, -step)) : null;
  const derived = fromRenewal && fromRenewal <= today ? fromRenewal : null;
  // The later of the two: a payment date from months ago doesn't hide last month's charge.
  if (stored && derived) return stored > derived ? stored : derived;
  return stored ?? derived;
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function planMissingInvoices(subs: InvoiceSub[], invoices: InvoiceOnFile[], now: Date = new Date()): PlannedAlert[] {
  const today = startOfDay(now).getTime();
  const bySub = new Map<string, number[]>();
  for (const inv of invoices) {
    if (!inv.subscriptionId) continue;
    const at = startOfDay(inv.invoiceDate ?? inv.createdAt).getTime();
    bySub.set(inv.subscriptionId, [...(bySub.get(inv.subscriptionId) ?? []), at]);
  }

  const plan: PlannedAlert[] = [];
  for (const s of subs) {
    if (s.amount <= 0 || s.status === "TRIAL") continue;
    const charge = lastCharge(s, now);
    if (!charge || !isCountedAt(s, charge)) continue;
    const age = (today - charge.getTime()) / DAY;
    if (age < GRACE_DAYS || age > LOOKBACK_DAYS) continue;
    // Only tools whose invoices are already being kept: a workspace that has
    // never uploaded one would otherwise get an alert for every tool at once.
    const kept = bySub.get(s.id);
    if (!kept?.length) continue;
    const from = charge.getTime() - EARLY_DAYS * DAY;
    if (kept.some((at) => at >= from)) continue;
    plan.push({
      dedupeKey: `invoice:${s.id}:${ymd(charge)}`,
      type: "MISSING_INVOICE",
      severity: "INFO",
      title: `No invoice for ${s.name} (${formatDate(charge)})`,
      message: `${formatMoney(s.amount, s.currency, { cents: true })} was charged on ${formatDate(charge)} and no invoice is on file. Upload it, or ask whoever has the vendor login.`,
      copy: { key: "missingInvoice", params: { name: s.name, date: date(charge), price: money(s.amount, s.currency) } },
      subscriptionId: s.id,
      email: false,
    });
  }
  return plan;
}
