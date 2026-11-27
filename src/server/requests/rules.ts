// Purchase requests: someone asks to buy something, a manager decides, and
// once it is bought it is tracked like everything else. Pure, so who may do
// what is unit-tested.
import { canManageMembers, canManageSpend } from "@/server/auth/permissions";
import type { Role } from "@/types";

export const REQUEST_CADENCES = ["ONE_TIME", "MONTHLY", "YEARLY"] as const;
export type RequestCadence = (typeof REQUEST_CADENCES)[number];

export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** What the page shows: an approved request that has been bought reads "bought". */
export type ShownRequestStatus = RequestStatus | "PURCHASED";

export interface RequestLike {
  status: RequestStatus;
  purchasedAt: Date | null;
  requesterId: string | null;
}

export const shownStatus = (r: Pick<RequestLike, "status" | "purchasedAt">): ShownRequestStatus =>
  r.status === "APPROVED" && r.purchasedAt ? "PURCHASED" : r.status;

/** Still needs someone: waiting for a decision, or approved and not bought yet. */
export const isOpen = (r: Pick<RequestLike, "status" | "purchasedAt">) => r.status === "PENDING" || (r.status === "APPROVED" && !r.purchasedAt);

const PER_YEAR: Record<RequestCadence, number> = { ONE_TIME: 1, MONTHLY: 12, YEARLY: 1 };

/** What saying yes commits to over a year; a one-off counts once. */
export const yearlyCost = (amount: number, cadence: RequestCadence) => Math.round(amount * PER_YEAR[cadence] * 100) / 100;

/**
 * Managers and up decide. A manager doesn't decide their own request (someone
 * else has to look at it); admins and the owner answer for the whole
 * workspace, so they may.
 */
export function canDecide(role: Role, memberId: string, r: RequestLike): boolean {
  if (r.status !== "PENDING" || !canManageSpend(role)) return false;
  return r.requesterId !== memberId || canManageMembers(role);
}

/** Whoever asked can take it back while nobody has decided; so can an admin. */
export function canWithdraw(role: Role, memberId: string, r: RequestLike): boolean {
  if (r.status !== "PENDING") return false;
  return r.requesterId === memberId || canManageMembers(role);
}

/** Approved and not bought yet: whoever asked, or anyone who manages spending, says when it is done. */
export function canMarkPurchased(role: Role, memberId: string, r: RequestLike): boolean {
  if (r.status !== "APPROVED" || r.purchasedAt) return false;
  return r.requesterId === memberId || canManageSpend(role);
}

/** Which subscription cycle a recurring request becomes; null for a one-off (an expense). */
export const subscriptionCycle = (cadence: RequestCadence) => (cadence === "MONTHLY" ? "MONTHLY" : cadence === "YEARLY" ? "ANNUAL" : null);

export interface RequestTotals {
  pending: number;
  /** Approved, still to buy. */
  toBuy: number;
  purchased: number;
  /** What approving everything that waits would commit to over a year, per currency. */
  pendingYearly: { currency: string; amount: number }[];
}

export function totals(rows: (Pick<RequestLike, "status" | "purchasedAt"> & { amount: number; currency: string; cadence: RequestCadence })[]): RequestTotals {
  const yearly = new Map<string, number>();
  let pending = 0;
  let toBuy = 0;
  let purchased = 0;
  for (const r of rows) {
    const shown = shownStatus(r);
    if (shown === "PENDING") {
      pending += 1;
      yearly.set(r.currency, (yearly.get(r.currency) ?? 0) + yearlyCost(r.amount, r.cadence));
    } else if (shown === "APPROVED") toBuy += 1;
    else if (shown === "PURCHASED") purchased += 1;
  }
  return {
    pending,
    toBuy,
    purchased,
    pendingYearly: [...yearly.entries()].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 })).sort((a, b) => b.amount - a.amount),
  };
}
