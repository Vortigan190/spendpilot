// Finds the charges that come back month after month in a statement, and
// turns them into subscriptions to review. Pure, so the judgement calls
// (what counts as recurring, how sure we are) are unit-tested.
import { lookupVendor, VENDORS } from "@/server/lib/constants";
import { normalizeToolName } from "@/server/services/duplicate-detector";
import type { BillingCycle } from "@/types";
import type { StatementRow } from "./csv";

export interface RecurringCandidate {
  /** Stable id for the review list: the normalized merchant name. */
  key: string;
  name: string;
  /** What the statement called it, so people recognise the line. */
  statementText: string;
  amount: number;
  billingCycle: BillingCycle;
  occurrences: number;
  firstCharge: Date;
  lastCharge: Date;
  nextRenewal: Date | null;
  /** Amounts move from charge to charge: metered billing, not a flat price. */
  varying: boolean;
  confidence: number;
}

const DAY = 86_400_000;

/** How many days apart charges are, for each cycle we can name. */
const CYCLES: { cycle: BillingCycle; min: number; max: number; days: number }[] = [
  { cycle: "MONTHLY", min: 25, max: 35, days: 30 },
  { cycle: "QUARTERLY", min: 80, max: 100, days: 91 },
  { cycle: "SEMI_ANNUAL", min: 165, max: 200, days: 182 },
  { cycle: "ANNUAL", min: 330, max: 400, days: 365 },
];

/** Payment processors and card networks that prefix the real merchant. */
const PREFIXES = /^(sq|sp|tst|paypal|pp|pay|sumup|stripe|izettle|amzn mktp|visa|mastercard|recurring|autopay|direct debit|dd|pos|carta|pagamento)\s*[*#:]?\s+/i;

/** Noise banks append: store numbers, cities, countries, references, dates. */
const SUFFIXES = [
  /\s+[\d-]{7,}.*$/, // phone and reference numbers, and everything after them
  /\b\d{4,}\b.*$/, // long reference numbers and everything after
  /\b(inc|llc|ltd|limited|gmbh|bv|srl|sa|co|corp|company|technologies|software)\b\.?/gi,
  /\b(usa?|uk|gb|ie|nl|de|fr|it|es|ca|au|sg|jp)\b$/i,
  /\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/g, // dates
  /\s+#\S+/g,
  /\.(com|io|co|net|org|us|app|ai)\b/gi,
];

const DISPLAY_NAMES: Record<string, string> = {
  aws: "AWS",
  github: "GitHub",
  gitlab: "GitLab",
  chatgpt: "ChatGPT",
  clickup: "ClickUp",
  digitalocean: "DigitalOcean",
  hubspot: "HubSpot",
  lastpass: "LastPass",
  posthog: "PostHog",
  quickbooks: "QuickBooks",
  "1password": "1Password",
};

const titleCase = (s: string) =>
  s.replace(/\w[^\s]*/g, (w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()));

/** "SQ *FIGMA INC 4155551234 CA" → "Figma" */
export function cleanMerchant(raw: string): string {
  let s = raw.replace(/\s+/g, " ").trim().replace(PREFIXES, "");
  for (const re of SUFFIXES) s = s.replace(re, " ");
  s = s.replace(/[*_|]+/g, " ").replace(/\s{2,}/g, " ").replace(/[\s,.-]+$/, "").trim();
  return s || raw.trim();
}

/** The vendor this statement line is for, when we recognise it. */
export function matchVendorKey(cleaned: string): string | null {
  const haystack = cleaned.toLowerCase();
  let best: string | null = null;
  for (const key of Object.keys(VENDORS)) {
    if (haystack === key || haystack.includes(key)) {
      if (!best || key.length > best.length) best = key;
    }
  }
  return best;
}

export function displayName(cleaned: string): string {
  const vendor = matchVendorKey(cleaned);
  if (vendor) return DISPLAY_NAMES[vendor] ?? titleCase(vendor);
  return DISPLAY_NAMES[cleaned.toLowerCase()] ?? titleCase(cleaned);
}

const median = (ns: number[]): number => {
  const sorted = [...ns].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Charges of the same merchant, spaced like a subscription and close enough
 * in size. One-off purchases, irregular shopping and tiny card checks are
 * left out: a wrong suggestion costs more attention than a missed one.
 */
export function findRecurring(rows: StatementRow[], now: Date = new Date()): RecurringCandidate[] {
  const groups = new Map<string, { rows: StatementRow[]; cleaned: string }>();
  for (const row of rows) {
    if (row.amount < 1) continue; // card verification charges and rounding
    const cleaned = cleanMerchant(row.description);
    const key = normalizeToolName(cleaned.toLowerCase());
    if (key.length < 2) continue;
    const group = groups.get(key) ?? { rows: [], cleaned };
    group.rows.push(row);
    groups.set(key, group);
  }

  const out: RecurringCandidate[] = [];
  for (const [key, group] of groups) {
    const charges = [...group.rows].sort((a, b) => a.date.getTime() - b.date.getTime());
    if (charges.length < 2) continue;

    const gaps: number[] = [];
    for (let i = 1; i < charges.length; i++) {
      gaps.push(Math.round((charges[i].date.getTime() - charges[i - 1].date.getTime()) / DAY));
    }
    const gap = median(gaps);
    const cycle = CYCLES.find((c) => gap >= c.min && gap <= c.max);
    if (!cycle) continue; // not on a billing rhythm we can name

    const amounts = charges.map((c) => c.amount);
    const typical = median(amounts);
    const spread = (Math.max(...amounts) - Math.min(...amounts)) / typical;
    if (spread > 0.6) continue; // same merchant, wildly different sums: not one subscription
    const varying = spread > 0.05;

    const steady = gaps.every((g) => Math.abs(g - gap) <= Math.max(4, gap * 0.2));
    const vendor = matchVendorKey(group.cleaned);
    const confidence = clamp(
      [0, 0, 0.55, 0.7, 0.8][Math.min(charges.length, 4)] +
        (steady ? 0.05 : -0.1) +
        (varying ? 0 : 0.05) +
        (vendor ? 0.05 : 0),
      0.3,
      0.95,
    );

    const last = charges[charges.length - 1];
    let next = new Date(last.date.getTime() + cycle.days * DAY);
    while (next < now) next = new Date(next.getTime() + cycle.days * DAY);

    out.push({
      key,
      name: displayName(group.cleaned),
      statementText: last.description,
      // The latest charge is what they pay now; metered bills vary around it.
      amount: round2(last.amount),
      billingCycle: varying ? "USAGE_BASED" : cycle.cycle,
      occurrences: charges.length,
      firstCharge: charges[0].date,
      lastCharge: last.date,
      nextRenewal: next,
      varying,
      confidence: round2(confidence),
    });
  }

  return out.sort((a, b) => b.confidence - a.confidence || b.amount - a.amount);
}

/** Candidates for tools the workspace already tracks, by name. */
export function splitKnown(
  candidates: RecurringCandidate[],
  trackedNames: string[],
): { fresh: RecurringCandidate[]; known: RecurringCandidate[] } {
  const tracked = new Set(trackedNames.map((n) => normalizeToolName(n.toLowerCase())));
  const fresh: RecurringCandidate[] = [];
  const known: RecurringCandidate[] = [];
  // Compare on the resolved vendor name, the same one the import uses, so the
  // list never offers something that would then be skipped as already tracked.
  for (const c of candidates) (tracked.has(normalizeToolName(c.name.toLowerCase())) ? known : fresh).push(c);
  return { fresh, known };
}

export { lookupVendor };
