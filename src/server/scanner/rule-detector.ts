// Deterministic receipt detector. Runs when no ANTHROPIC_API_KEY is set, and
// as the fallback when a Claude call fails. Precise rather than clever: it
// only reports a subscription when it finds a service, an amount and a
// billing signal.
import { VENDORS } from "@/server/lib/constants";
import type { BillingCycle } from "@/types";
import type { Detection, Detector, RawEmail } from "./types";

const RECEIPT_WORDS = /\b(receipt|invoice|payment (received|confirmation|successful)|you('ve| have) been charged|subscription|renew(s|al|ed)|billing|your plan)\b/i;
const NOT_SAAS = /\b(order (has )?shipped|out for delivery|tracking number|webinar|newsletter|flight|hotel|reservation)\b/i;
const FREE_MAIL = /^(gmail|googlemail|outlook|hotmail|yahoo|icloud|proton|protonmail)\./i;

const CURRENCY_SYMBOL: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP" };
const AMOUNT =
  /(?:(US\$|\$|€|£)\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?))|(?:(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+\.\d{2})\s?(USD|EUR|GBP))/g;
const TOTAL_WORDS = String.raw`\b(total|amount (paid|due|charged)|charged|you paid|grand total)\b`;
const TOTAL_LINE = new RegExp(`^.*${TOTAL_WORDS}.*$`, "gim"); // only with match()/matchAll()
const HAS_TOTAL = new RegExp(TOTAL_WORDS, "i");

const CYCLES: [RegExp, BillingCycle][] = [
  [/\b(annual(ly)?|yearly|per year|\/\s?yr|\/\s?year|12 months)\b/i, "ANNUAL"],
  [/\b(quarterly|every 3 months|per quarter)\b/i, "QUARTERLY"],
  [/\b(every 6 months|semi-?annual(ly)?)\b/i, "SEMI_ANNUAL"],
  [/\b(monthly|per month|\/\s?mo(nth)?|each month|every month)\b/i, "MONTHLY"],
];

const RENEWAL = /\b(?:renews? on|next (?:billing|payment|charge|invoice) (?:date|on)?|will renew on|next renewal)[:\s]+([A-Z][a-z]{2,8}\.? \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]{2,8} \d{4})/i;
const URL = /https?:\/\/[^\s<>"')]+/g;
const CANCEL_HINT = /(cancel|billing|subscription|manage|account\/plan|settings\/plan)/i;
const ACCOUNT = /\b(?:account|signed in as|for)[:\s]+([\w.+-]+@[\w-]+\.[\w.]+)/i;

export function senderDomain(from: string): string | null {
  const m = from.match(/@([\w.-]+)/);
  if (!m) return null;
  const parts = m[1].toLowerCase().split(".");
  return parts.slice(-2).join("."); // mail.notion.so -> notion.so
}

function displayName(from: string): string | null {
  const m = from.match(/^\s*"?([^"<]+?)"?\s*</);
  return m ? m[1].trim() : null;
}

function titleCase(s: string) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Vendor from the catalog (by sender domain), else from the sender's name. */
export function identifyService(email: RawEmail): { name: string; known: boolean } | null {
  const domain = senderDomain(email.from);
  if (domain && !FREE_MAIL.test(domain)) {
    // Several products can share a domain (atlassian.com: Jira, Confluence);
    // prefer the one the email actually names.
    const candidates = Object.keys(VENDORS).filter(
      (key) => VENDORS[key].domain.split(".").slice(-2).join(".") === domain,
    );
    if (candidates.length) {
      const text = `${email.subject}\n${email.body}`.toLowerCase();
      const named = candidates.find((key) => text.includes(key)) ?? candidates[0];
      return { name: titleCase(named), known: true };
    }
  }
  const name = displayName(email.from)
    ?.replace(/\b(billing|team|support|payments?|invoices?|receipts?|no-?reply|notifications?|accounts?)\b/gi, "")
    .replace(/[-|·,]+$/, "")
    .trim();
  if (name && name.length >= 2) return { name, known: false };
  if (domain && !FREE_MAIL.test(domain)) return { name: titleCase(domain.split(".")[0]), known: false };
  return null;
}

function parseAmounts(text: string): { amount: number; currency: string }[] {
  const out: { amount: number; currency: string }[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    const symbol = m[1];
    const raw = m[2] ?? m[3];
    const code = symbol ? CURRENCY_SYMBOL[symbol.replace("US", "")] : m[4];
    const amount = Number(raw.replace(/,/g, ""));
    if (code && Number.isFinite(amount) && amount > 0) out.push({ amount, currency: code });
  }
  return out;
}

/** Prefer the amount on a "Total / Amount paid" line; else the largest one. */
export function extractAmount(text: string): { amount: number; currency: string } | null {
  for (const line of text.match(TOTAL_LINE) ?? []) {
    const found = parseAmounts(line);
    if (found.length) return found[found.length - 1];
  }
  const all = parseAmounts(text);
  if (!all.length) return null;
  return all.reduce((a, b) => (b.amount > a.amount ? b : a));
}

export function extractCycle(text: string): BillingCycle | null {
  for (const [re, cycle] of CYCLES) if (re.test(text)) return cycle;
  return null;
}

export function extractRenewal(text: string): Date | null {
  const m = text.match(RENEWAL);
  if (!m) return null;
  const d = new Date(m[1].replace(/\./, ""));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function extractCancelUrl(text: string): string | null {
  return (text.match(URL) ?? []).find((u) => CANCEL_HINT.test(u)) ?? null;
}

export function detectByRules(email: RawEmail): Detection | null {
  const text = `${email.subject}\n${email.body}`;
  if (NOT_SAAS.test(text) || !RECEIPT_WORDS.test(text)) return null;

  const service = identifyService(email);
  const money = extractAmount(email.body) ?? extractAmount(email.subject);
  const cycle = extractCycle(text);
  if (!service || !money || !cycle) return null;

  let confidence = 0.45;
  if (service.known) confidence += 0.25;
  if (RECEIPT_WORDS.test(email.subject)) confidence += 0.1;
  if (HAS_TOTAL.test(email.body)) confidence += 0.1;

  return {
    serviceName: service.name,
    amount: money.amount,
    currency: money.currency,
    billingCycle: cycle,
    nextRenewal: extractRenewal(text),
    accountEmail: text.match(ACCOUNT)?.[1] ?? null,
    cancellationUrl: extractCancelUrl(email.body),
    confidence: Math.min(0.95, Math.round(confidence * 100) / 100),
    emailId: email.id,
    emailDate: email.date,
  };
}

export const ruleDetector: Detector = {
  name: "rules",
  detect: async (email) => detectByRules(email),
};
