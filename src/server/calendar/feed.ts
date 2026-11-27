// The calendar feed's secret address. The token is the only thing that opens
// the feed, so it is treated like an API key: random, shown once, and stored
// only as a SHA-256 hash. Pure.
import { createHash, randomBytes } from "node:crypto";
import type { CalendarEvent, CalendarKind } from "@/lib/calendar";

export const hashFeedToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function newFeedToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashFeedToken(token) };
}

/** 32 random bytes in base64url: anything else isn't one of ours, and never reaches the database. */
export const isFeedToken = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);

export const feedUrl = (baseUrl: string, token: string) => `${baseUrl.replace(/\/$/, "")}/api/calendar/${token}.ics`;

/** How far the feed looks: a month back (so last week's entries don't vanish) and a year ahead. */
export const FEED_DAYS_BACK = 31;
export const FEED_DAYS_AHEAD = 366;

/** Message key of each event's title in the feed ("calendar.ics_<kind>"); those with an amount take {amount}. */
export const icsKey = (kind: CalendarKind) => `ics_${kind}`;

export function icsSummary(event: CalendarEvent, text: (key: string, params: Record<string, string>) => string, money: (amount: number, currency: string) => string): string {
  return text(icsKey(event.kind), { title: event.title, amount: event.amount !== null && event.currency ? money(event.amount, event.currency) : "" });
}
