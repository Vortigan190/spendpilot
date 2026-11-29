// Which alerts should exist right now (spec §1.2 "Renewal Alerts", §2.2
// AlertType). Pure: the same subscriptions and date always give the same
// plan, and each alert carries a stable dedupeKey naming its condition.
import { addMonths } from "date-fns";
import { formatDate, formatMoney } from "@/lib/formatters";
import { date, group as groupName, list, money, type AlertCopy } from "./copy";
import { findDuplicates } from "@/server/services/duplicate-detector";
import { idleSeats } from "@/server/services/seats";
import { isReviewed } from "@/server/services/health-scorer";
import {
  daysUntil,
  isCountedAt,
  monthOverMonth,
  spendSeries,
  startOfDay,
  toMonthly,
} from "@/server/services/spend";
import type { BillingCycle, SpendItem } from "@/types";

export type AlertKind =
  | "RENEWAL_7_DAYS"
  | "RENEWAL_1_DAY"
  | "CANCEL_DEADLINE"
  | "USAGE_CHECK"
  | "DUPLICATE_DETECTED"
  | "NO_OWNER_ASSIGNED"
  | "SPEND_SPIKE"
  | "UNUSED_SEATS"
  | "MISSING_INVOICE";

export interface PlannedAlert {
  dedupeKey: string;
  type: AlertKind;
  severity: "INFO" | "WARNING" | "CRITICAL";
  title: string;
  message: string;
  /** The same text as a key and raw values, for the reader's language. */
  copy: AlertCopy;
  subscriptionId: string | null;
  /** Goes into the daily email; the rest live in the alert center and the weekly digest. */
  email: boolean;
}

export type AlertSub = SpendItem & { currency: string; seats?: number | null; seatsUsed?: number | null; noticeDays?: number; usageCheckedAt?: Date | null };

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Alert kinds whose condition is re-checked every day and resolved when it goes away. */
export const CONDITION_KINDS: AlertKind[] = [
  "RENEWAL_7_DAYS",
  "RENEWAL_1_DAY",
  "CANCEL_DEADLINE",
  "USAGE_CHECK",
  "DUPLICATE_DETECTED",
  "NO_OWNER_ASSIGNED",
  "SPEND_SPIKE",
  "UNUSED_SEATS",
  "MISSING_INVOICE",
];

/** Open usage questions at a time; the rest wait for answers or the next quarter. */
export const USAGE_CHECKS_PER_RUN = 6;

export function planAlerts(subs: AlertSub[], now: Date = new Date()): PlannedAlert[] {
  const active = subs.filter((s) => isCountedAt(s, now));
  const plan: PlannedAlert[] = [];

  for (const s of active) {
    if (!s.nextRenewalDate) continue;
    const days = daysUntil(s.nextRenewalDate, now);
    const price = formatMoney(s.amount, s.currency, { cents: true });
    const on = formatDate(s.nextRenewalDate);
    const reviewed = isReviewed(s, now);
    const params = { name: s.name, date: date(s.nextRenewalDate), price: money(s.amount, s.currency) };

    if (days >= 2 && days <= 7) {
      plan.push({
        dedupeKey: `renewal7:${s.id}:${ymd(s.nextRenewalDate)}`,
        type: "RENEWAL_7_DAYS",
        severity: "INFO",
        title: `${s.name} renews on ${on}`,
        message: reviewed
          ? `${price} on ${on}. Already reviewed, so nothing to do unless plans changed.`
          : `${price} on ${on}. Keep it, downgrade, or cancel before then.`,
        copy: { key: reviewed ? "renewal7Reviewed" : "renewal7", params },
        subscriptionId: s.id,
        email: true,
      });
    } else if (days >= 0 && days <= 1) {
      plan.push({
        dedupeKey: `renewal1:${s.id}:${ymd(s.nextRenewalDate)}`,
        type: "RENEWAL_1_DAY",
        severity: reviewed ? "INFO" : "CRITICAL",
        title: `Last call: ${s.name} renews on ${on}`,
        message: reviewed
          ? `${price} on ${on}. Already reviewed.`
          : `${price} on ${on}, and nobody has reviewed it. Last chance to cancel or change the plan.`,
        copy: { key: reviewed ? "renewal1Reviewed" : "renewal1", params },
        subscriptionId: s.id,
        email: true,
      });
    }

    // A notice term turns the useful warning into "cancel by", not "renews on":
    // by the renewal itself it is too late to cancel.
    const notice = s.noticeDays ?? 0;
    if (notice > 0) {
      const deadline = new Date(s.nextRenewalDate.getTime() - notice * 86_400_000);
      const left = daysUntil(deadline, now);
      if (left >= 0 && left <= 14) {
        plan.push({
          dedupeKey: `canceldeadline:${s.id}:${ymd(s.nextRenewalDate)}`,
          type: "CANCEL_DEADLINE",
          severity: left <= 3 ? "CRITICAL" : "WARNING",
          title: `Cancellation deadline for ${s.name}: ${formatDate(deadline)}`,
          message: `It renews on ${on} (${price}) with ${notice} days' notice: to not renew, cancel by ${formatDate(deadline)}.`,
          copy: { key: "cancelDeadline", params: { ...params, deadline: date(deadline), notice } },
          subscriptionId: s.id,
          email: true,
        });
      }
    }
  }

  // Once a quarter, the owner of a tool that has been around a while is asked
  // whether it is still used. The cheap version of usage data: a person.
  const quarterAgo = now.getTime() - 90 * 86_400_000;
  const quarterKey = `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
  const due = active.filter(
    (s) => s.ownerId && s.createdAt.getTime() <= quarterAgo && !(s.usageCheckedAt && s.usageCheckedAt.getTime() > quarterAgo),
  );
  // A handful at a time, dearest first: twenty questions at once get none answered.
  for (const s of due.sort((a, b) => b.amount - a.amount).slice(0, USAGE_CHECKS_PER_RUN)) {
    plan.push({
      dedupeKey: `usagecheck:${s.id}:${quarterKey}`,
      type: "USAGE_CHECK",
      severity: "INFO",
      title: `Still using ${s.name}?`,
      message: `Quarterly check: answer with one click, so the next cut starts from real use.`,
      copy: { key: "usageCheck", params: { name: s.name } },
      subscriptionId: s.id,
      email: false,
    });
  }

  for (const group of findDuplicates(active)) {
    if (group.items.every((i) => isReviewed(i, now))) continue;
    const monthly = group.items.reduce((sum, i) => sum + toMonthly(i.amount, i.billingCycle), 0);
    const names = group.items.map((i) => i.name);
    plan.push({
      dedupeKey: `dup:${group.key}:${group.items.map((i) => i.id).sort().join(",")}`,
      type: "DUPLICATE_DETECTED",
      severity: "WARNING",
      title: `${group.items.length} ${group.label.toLowerCase()} tools: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}`,
      message: `You pay ${formatMoney(monthly)}/mo for tools that do the same job. Pick one before the next renewal.`,
      copy: {
        key: "duplicate",
        params: {
          count: group.items.length,
          group: groupName(group.key),
          names: list(names, names.length),
          monthly: money(monthly, group.items[0]?.currency ?? "EUR", false),
        },
      },
      subscriptionId: null,
      email: false,
    });
  }

  for (const s of active) {
    if (s.ownerId) continue;
    plan.push({
      dedupeKey: `owner:${s.id}`,
      type: "NO_OWNER_ASSIGNED",
      severity: "INFO",
      title: `Nobody owns ${s.name}`,
      message: "Assign an owner, so someone can answer: do we still need it, and who can cancel it?",
      copy: { key: "noOwner", params: { name: s.name } },
      subscriptionId: s.id,
      email: false,
    });
  }

  for (const s of active) {
    const idle = idleSeats({ amount: s.amount, billingCycle: s.billingCycle, seats: s.seats ?? null, seatsUsed: s.seatsUsed ?? null });
    if (!idle) continue;
    plan.push({
      // The counts are in the key: a new seat count is a new finding.
      dedupeKey: `seats:${s.id}:${idle.seats}:${idle.seats - idle.unused}`,
      type: "UNUSED_SEATS",
      severity: "INFO",
      title: `${s.name}: ${idle.unused} of ${idle.seats} seats unused`,
      message: `About ${formatMoney(idle.yearly, s.currency)} a year for seats nobody uses. Lower the seat count before the next renewal.`,
      copy: {
        key: "unusedSeats",
        params: { name: s.name, unused: idle.unused, seats: idle.seats, yearly: money(idle.yearly, s.currency, false) },
      },
      subscriptionId: s.id,
      email: false,
    });
  }

  const growth = monthOverMonth(spendSeries(subs, 2, now));
  if (growth !== null && growth > 0.2) {
    plan.push({
      dedupeKey: `spike:${ymd(now).slice(0, 7)}`,
      type: "SPEND_SPIKE",
      severity: "WARNING",
      title: `SaaS spend is up ${Math.round(growth * 100)}% this month`,
      message: "Check what was added this month, and whether any tool changed price.",
      copy: { key: "spike", params: { pct: Math.round(growth * 100) } },
      subscriptionId: null,
      email: false,
    });
  }

  return plan;
}

const CYCLE_MONTHS: Partial<Record<BillingCycle, number>> = {
  MONTHLY: 1,
  USAGE_BASED: 1,
  QUARTERLY: 3,
  SEMI_ANNUAL: 6,
  ANNUAL: 12,
};

/**
 * A renewal date in the past means the charge happened: move it forward by
 * whole billing cycles until it's today or later. null when the cycle has no
 * fixed length (one-time, custom).
 */
export function nextRenewalAfter(date: Date, cycle: BillingCycle, now: Date = new Date()): Date | null {
  const step = CYCLE_MONTHS[cycle];
  if (!step) return null;
  const today = startOfDay(now);
  let next = date;
  for (let i = 1; next < today; i++) next = addMonths(date, step * i);
  return next;
}
