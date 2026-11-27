// Contracts and quotes: which term a contract is in, when notice is due, what
// it is worth a year; whether a quote has expired, which is the cheapest. Pure,
// so the date arithmetic is unit-tested. Dates are calendar days (UTC midnight).

export const CONTRACT_BILLINGS = ["ONE_OFF", "MONTHLY", "QUARTERLY", "YEARLY"] as const;
export type ContractBilling = (typeof CONTRACT_BILLINGS)[number];

export interface ContractLike {
  startDate: Date;
  endDate: Date | null;
  autoRenew: boolean;
  renewalMonths: number;
  noticeDays: number;
  cancelledAt: Date | null;
  amount: number | null;
  billing: ContractBilling;
}

export type ContractState =
  | "upcoming" // not started yet
  | "active"
  | "renewing" // auto-renews, and the notice deadline is near
  | "ending" // ends soon and won't renew
  | "cancelled" // notice given: runs to the end of this term
  | "ended";

export interface ContractTerm {
  state: ContractState;
  /** End of the current term; null for an open-ended contract. */
  termEnd: Date | null;
  /** How many times it has renewed so far. */
  renewals: number;
  /** Last day to give notice so it doesn't renew; null when there's nothing to cancel. */
  noticeBy: Date | null;
  daysToEnd: number | null;
  daysToNotice: number | null;
}

const DAY = 86_400_000;
/** "Soon": how far ahead the page and the alerts look. */
export const SOON_DAYS = 30;

export const today = (now: Date = new Date()) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
const days = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / DAY);

/** Same day `months` later; the 31st becomes the month's last day. */
export function addMonths(d: Date, months: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)));
}

export function termOf(c: ContractLike, now: Date = new Date()): ContractTerm {
  const t = today(now);
  if (c.startDate > t) {
    return { state: "upcoming", termEnd: c.endDate, renewals: 0, noticeBy: null, daysToEnd: c.endDate ? days(t, c.endDate) : null, daysToNotice: null };
  }
  if (!c.endDate) {
    return { state: c.cancelledAt ? "cancelled" : "active", termEnd: null, renewals: 0, noticeBy: null, daysToEnd: null, daysToNotice: null };
  }

  let end = c.endDate;
  let renewals = 0;
  const step = Math.max(1, c.renewalMonths);
  // Renewals happen at each term's end unless notice was given before it.
  while (end < t && c.autoRenew && !(c.cancelledAt && c.cancelledAt <= end)) {
    end = addMonths(end, step);
    renewals += 1;
  }
  const daysToEnd = days(t, end);
  if (end < t) return { state: "ended", termEnd: end, renewals, noticeBy: null, daysToEnd, daysToNotice: null };

  const renews = c.autoRenew && !c.cancelledAt;
  const noticeBy = renews && c.noticeDays > 0 ? new Date(end.getTime() - c.noticeDays * DAY) : renews ? end : null;
  const daysToNotice = noticeBy ? days(t, noticeBy) : null;
  let state: ContractState = "active";
  if (c.cancelledAt) state = "cancelled";
  else if (!c.autoRenew && daysToEnd <= SOON_DAYS) state = "ending";
  else if (renews && daysToNotice !== null && daysToNotice >= 0 && daysToNotice <= SOON_DAYS) state = "renewing";
  return { state, termEnd: end, renewals, noticeBy, daysToEnd, daysToNotice };
}

const PER_YEAR: Record<ContractBilling, number> = { ONE_OFF: 0, MONTHLY: 12, QUARTERLY: 4, YEARLY: 1 };

/** What it costs a year; a one-off contract counts its price once. */
export function yearlyValue(c: Pick<ContractLike, "amount" | "billing">): number | null {
  if (c.amount === null) return null;
  return Math.round((c.billing === "ONE_OFF" ? c.amount : c.amount * PER_YEAR[c.billing]) * 100) / 100;
}

export interface PlannedContractAlert {
  kind: "CONTRACT_NOTICE" | "CONTRACT_ENDING";
  dedupeKey: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  /** Dates as YYYY-MM-DD, for the alert text. */
  date: string;
  daysLeft: number;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The alerts a contract calls for right now:
 * - the notice deadline is within 30 days (critical within 7): decide whether to keep it;
 * - it ends within 30 days without renewing: replace it or let it go.
 */
export function contractAlerts(id: string, c: ContractLike, now: Date = new Date()): PlannedContractAlert[] {
  const term = termOf(c, now);
  const out: PlannedContractAlert[] = [];
  if (term.noticeBy && term.daysToNotice !== null && term.daysToNotice >= 0 && term.daysToNotice <= SOON_DAYS) {
    out.push({
      kind: "CONTRACT_NOTICE",
      dedupeKey: `contract-notice:${id}:${ymd(term.noticeBy)}`,
      severity: term.daysToNotice <= 7 ? "CRITICAL" : "WARNING",
      date: ymd(term.noticeBy),
      daysLeft: term.daysToNotice,
    });
  }
  if ((term.state === "ending" || term.state === "cancelled") && term.termEnd && term.daysToEnd !== null && term.daysToEnd <= SOON_DAYS) {
    out.push({
      kind: "CONTRACT_ENDING",
      dedupeKey: `contract-end:${id}:${ymd(term.termEnd)}`,
      severity: "INFO",
      date: ymd(term.termEnd),
      daysLeft: term.daysToEnd,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------- quotes

export type QuoteStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ShownQuoteStatus = QuoteStatus | "EXPIRED";

export function quoteStatus(q: { status: QuoteStatus; validUntil: Date | null }, now: Date = new Date()): ShownQuoteStatus {
  return q.status === "PENDING" && q.validUntil && q.validUntil < today(now) ? "EXPIRED" : q.status;
}

/** Quotes grouped by request (each ungrouped quote on its own), the cheapest open one marked. */
export function groupQuotes<Q extends { id: string; request: string | null; amount: number; currency: string; shown: ShownQuoteStatus }>(
  quotes: Q[],
): { request: string | null; quotes: Q[]; cheapestId: string | null }[] {
  const groups = new Map<string, Q[]>();
  for (const q of quotes) {
    const key = q.request?.trim() ? `r:${q.request.trim().toLowerCase()}` : `q:${q.id}`;
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  return [...groups.values()].map((items) => {
    const open = items.filter((q) => q.shown === "PENDING");
    // Only compare like with like: the currency most of them use.
    const currency = open[0]?.currency;
    const cheapest = open.length > 1 ? [...open].filter((q) => q.currency === currency).sort((a, b) => a.amount - b.amount)[0] : null;
    return {
      request: items[0].request?.trim() || null,
      quotes: [...items].sort((a, b) => a.amount - b.amount),
      cheapestId: cheapest?.id ?? null,
    };
  });
}
