// Seats paid for and not used: the cheapest saving there is, because the tool
// stays and only the plan shrinks. Pure, so the thresholds are unit-tested.
import type { BillingCycle } from "@/types";
import { round2, toMonthly } from "./spend";

export interface SeatItem {
  amount: number;
  billingCycle: BillingCycle;
  currency?: string;
  seats: number | null;
  seatsUsed: number | null;
}

export interface IdleSeats {
  unused: number;
  seats: number;
  /** What the unused seats cost a year: the price split evenly across the seats. */
  yearly: number;
}

/**
 * Worth a word when at least one seat in seven sits empty. Fewer than that is
 * normal headroom for the next hire, not waste.
 */
export const IDLE_SHARE = 0.15;

export function idleSeats(s: SeatItem): IdleSeats | null {
  if (s.seats == null || s.seatsUsed == null || s.seats < 2) return null;
  const unused = s.seats - Math.max(0, s.seatsUsed);
  if (unused < 1 || unused / s.seats < IDLE_SHARE) return null;
  const monthly = toMonthly(s.amount, s.billingCycle);
  if (monthly <= 0) return null;
  return { unused, seats: s.seats, yearly: round2((monthly * 12 * unused) / s.seats) };
}

export interface IdleSeatsTotal {
  yearly: number;
  seats: number;
  tools: number;
}

/** Across the workspace, in one currency (other currencies are left out, not converted). */
export function idleSeatsTotal(items: SeatItem[], currency: string): IdleSeatsTotal {
  let yearly = 0;
  let seats = 0;
  let tools = 0;
  for (const i of items) {
    if ((i.currency ?? currency).toUpperCase() !== currency.toUpperCase()) continue;
    const idle = idleSeats(i);
    if (!idle) continue;
    yearly += idle.yearly;
    seats += idle.unused;
    tools += 1;
  }
  return { yearly: round2(yearly), seats, tools };
}
