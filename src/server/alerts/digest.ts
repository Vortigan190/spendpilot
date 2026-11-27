// Who gets which email, and what goes in the weekly digest. Pure.
import { upcomingRenewals, monthlyTotal } from "@/server/services/spend";
import type { Role } from "@/types";
import type { AlertSub } from "./plan";

export interface Recipient {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  /** Language of their emails; null or missing = the default. */
  locale?: string | null;
}

/**
 * One email a day at most per person (spec §1.2): owners, admins and managers
 * get every alert, everyone else only the ones about tools they own.
 */
export function groupForRecipients<A extends { subscriptionOwnerId: string | null }>(
  alerts: A[],
  members: Recipient[],
): { recipient: Recipient; alerts: A[] }[] {
  return members
    .map((m) => ({
      recipient: m,
      alerts:
        m.role === "OWNER" || m.role === "ADMIN" || m.role === "MANAGER"
          ? alerts
          : alerts.filter((a) => a.subscriptionOwnerId === m.id),
    }))
    .filter((g) => g.alerts.length > 0);
}

export interface WeeklyDigest {
  monthly: number;
  renewals: { id: string; name: string; amount: number; currency: string; date: Date }[];
  renewalsTotal: number;
  pendingReview: number;
  health: { score: number; grade: string; issues: string[] };
}

export function buildWeeklyDigest(
  subs: (AlertSub & { name: string })[],
  health: { score: number; grade: string; issues: string[] },
  now: Date = new Date(),
): WeeklyDigest {
  const renewals = upcomingRenewals(subs, 7, now).map((s) => ({
    id: s.id,
    name: s.name,
    amount: s.amount,
    currency: s.currency,
    date: s.nextRenewalDate!,
  }));
  return {
    monthly: monthlyTotal(subs, now),
    renewals,
    renewalsTotal: Math.round(renewals.reduce((sum, r) => sum + r.amount, 0) * 100) / 100,
    pendingReview: subs.filter((s) => s.status === "PENDING_REVIEW" && !s.archivedAt).length,
    health: { score: health.score, grade: health.grade, issues: health.issues.slice(0, 3) },
  };
}
