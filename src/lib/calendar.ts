// The payment calendar's vocabulary and month arithmetic, shared by the server
// (which builds the events) and the page (which lays them on a grid). Pure.
// Days are keys like "2026-12-01"; months like "2026-12".

export const CALENDAR_KINDS = ["renewal", "trial", "contract", "notice", "contractEnd", "expense"] as const;
export type CalendarKind = (typeof CALENDAR_KINDS)[number];

export interface CalendarEvent {
  /** Stable for the same row and day: the React key, and the event's UID in the calendar feed. */
  id: string;
  /** "2026-12-01" */
  date: string;
  kind: CalendarKind;
  /** The subscription, contract or expense it is about. */
  title: string;
  /** null for deadlines, which cost nothing by themselves. */
  amount: number | null;
  currency: string | null;
  href: string;
  /** An unpaid expense whose due date has passed. */
  overdue: boolean;
}

export interface CalendarSummary {
  /** Money still to go out in the period, from today on (plus what is overdue), per currency. */
  due: { currency: string; amount: number }[];
  /** Everything with an amount in the period, per currency. */
  total: { currency: string; amount: number }[];
  renewals: number;
  deadlines: number;
  overdue: number;
}

const DAY = 86_400_000;

export const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Today as a day key, in the reader's own time zone. */
export const todayKey = (now: Date = new Date()) => ymd(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export const isMonthKey = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** "2026-12" → its first day and the first day of the next month (UTC midnights). */
export function monthBounds(month: string): { from: Date; to: Date } {
  const [y, m] = month.split("-").map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1)), to: new Date(Date.UTC(y, m, 1)) };
}

/** `months` after (or before) a "YYYY-MM" key. */
export function shiftMonth(month: string, months: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * The weeks of a month for a grid that starts on Monday: each cell is a day
 * key, with the last days of the month before and the first of the next
 * filling the first and last week.
 */
export function monthGrid(month: string): string[][] {
  const { from, to } = monthBounds(month);
  const lead = (from.getUTCDay() + 6) % 7; // Monday = 0
  const weeks: string[][] = [];
  for (let d = new Date(from.getTime() - lead * DAY); d < to; ) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++, d = new Date(d.getTime() + DAY)) week.push(ymd(d));
    weeks.push(week);
  }
  return weeks;
}
