// Health Score 0-100 over five dimensions (spec §2.5).
import type { SpendItem } from "@/types";
import { findDuplicates } from "./duplicate-detector";
import { daysUntil, isCountedAt, monthOverMonth, spendSeries, upcomingRenewals } from "./spend";

export type IssueKind =
  | "NO_OWNER"
  | "RENEWAL_UNREVIEWED"
  | "DUPLICATE"
  | "SPEND_SPIKE"
  | "INCOMPLETE_DATA";

export interface HealthIssue {
  kind: IssueKind;
  severity: "info" | "warning" | "critical";
  /** Numbers and names for the message; the wording lives in messages/*.json. */
  params: Record<string, string | number>;
  subscriptionIds: string[];
}

export interface HealthDimension {
  key: "ownership" | "renewals" | "duplicates" | "trend" | "completeness";
  score: number;
  max: number;
}

export type Grade = "A+" | "A" | "B" | "C" | "D";

export interface HealthReport {
  score: number;
  grade: Grade;
  tone: "green" | "yellow" | "orange" | "red";
  dimensions: HealthDimension[];
  issues: HealthIssue[];
}

/** A review counts if it happened within this window before now. */
export const REVIEW_WINDOW_DAYS = 60;

export function isReviewed(item: SpendItem, now: Date): boolean {
  if (!item.reviewedAt) return false;
  return now.getTime() - item.reviewedAt.getTime() <= REVIEW_WINDOW_DAYS * 86_400_000;
}

function ownershipScore(active: SpendItem[]): { score: number; unowned: SpendItem[] } {
  const unowned = active.filter((i) => !i.ownerId);
  if (active.length === 0) return { score: 25, unowned };
  const pct = (active.length - unowned.length) / active.length;
  const score = pct === 1 ? 25 : pct > 0.8 ? 15 : pct > 0.5 ? 10 : 0;
  return { score, unowned };
}

function renewalScore(active: SpendItem[], now: Date) {
  const upcoming = upcomingRenewals(active, 30, now);
  const unreviewed = upcoming.filter((i) => !isReviewed(i, now));
  const urgent = unreviewed.filter((i) => daysUntil(i.nextRenewalDate!, now) <= 7);
  let score: number;
  if (upcoming.length === 0 || unreviewed.length === 0) score = 25;
  else if (urgent.length > 0) score = 0;
  else score = (upcoming.length - unreviewed.length) / upcoming.length > 0.8 ? 15 : 5;
  return { score, unreviewed, urgent };
}

function duplicateScore(active: SpendItem[], now: Date) {
  const groups = findDuplicates(active);
  const open = groups.filter((g) => g.items.some((i) => !isReviewed(i, now)));
  const score = groups.length === 0 ? 20 : open.length === 0 ? 10 : 0;
  return { score, open };
}

function trendScore(items: SpendItem[], now: Date) {
  const series = spendSeries(items, 2, now);
  const growth = monthOverMonth(series) ?? 0;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const addedThisMonth = items.some((i) => i.createdAt >= monthStart && isCountedAt(i, now));
  let score: number;
  if (growth <= 0) score = 15;
  else if (growth < 0.1) score = 10;
  else if (growth <= 0.2) score = 5;
  else score = addedThisMonth ? 5 : 0;
  return { score, growth };
}

/** Has amount, cycle, category, and a renewal date when the cycle needs one. */
export function isComplete(i: SpendItem): boolean {
  const needsRenewal = i.billingCycle !== "ONE_TIME" && i.billingCycle !== "USAGE_BASED";
  return i.amount > 0 && !!i.categoryId && (!needsRenewal || i.nextRenewalDate !== null);
}

function completenessScore(active: SpendItem[]) {
  const incomplete = active.filter((i) => !isComplete(i));
  if (active.length === 0) return { score: 15, incomplete };
  const pct = (active.length - incomplete.length) / active.length;
  const score = pct > 0.9 ? 15 : pct > 0.7 ? 10 : pct > 0.5 ? 5 : 0;
  return { score, incomplete };
}

export function gradeFor(score: number): Pick<HealthReport, "grade" | "tone"> {
  if (score >= 90) return { grade: "A+", tone: "green" };
  if (score >= 80) return { grade: "A", tone: "green" };
  if (score >= 70) return { grade: "B", tone: "yellow" };
  if (score >= 60) return { grade: "C", tone: "orange" };
  return { grade: "D", tone: "red" };
}

export function computeHealth(items: SpendItem[], now: Date = new Date()): HealthReport {
  const active = items.filter((i) => isCountedAt(i, now));

  const own = ownershipScore(active);
  const ren = renewalScore(active, now);
  const dup = duplicateScore(active, now);
  const trend = trendScore(items, now);
  const comp = completenessScore(active);

  const dimensions: HealthDimension[] = [
    { key: "ownership", score: own.score, max: 25 },
    { key: "renewals", score: ren.score, max: 25 },
    { key: "duplicates", score: dup.score, max: 20 },
    { key: "trend", score: trend.score, max: 15 },
    { key: "completeness", score: comp.score, max: 15 },
  ];

  const issues: HealthIssue[] = [];
  if (ren.unreviewed.length > 0) {
    issues.push({
      kind: "RENEWAL_UNREVIEWED",
      severity: ren.urgent.length > 0 ? "critical" : "warning",
      params: { count: ren.unreviewed.length },
      subscriptionIds: ren.unreviewed.map((i) => i.id),
    });
  }
  for (const g of dup.open) {
    issues.push({
      kind: "DUPLICATE",
      severity: "warning",
      // `kind` is the group key; the page names it in the reader's language (dupGroups).
      params: { count: g.items.length, kind: g.key, names: g.items.map((i) => i.name).join(", ") },
      subscriptionIds: g.items.map((i) => i.id),
    });
  }
  if (own.unowned.length > 0) {
    issues.push({
      kind: "NO_OWNER",
      severity: own.score === 0 ? "critical" : "warning",
      params: { count: own.unowned.length },
      subscriptionIds: own.unowned.map((i) => i.id),
    });
  }
  if (trend.growth > 0.2) {
    issues.push({
      kind: "SPEND_SPIKE",
      severity: "warning",
      params: { percent: Math.round(trend.growth * 100) },
      subscriptionIds: [],
    });
  }
  if (comp.incomplete.length > 0) {
    issues.push({
      kind: "INCOMPLETE_DATA",
      severity: "info",
      params: { count: comp.incomplete.length },
      subscriptionIds: comp.incomplete.map((i) => i.id),
    });
  }

  const score = dimensions.reduce((s, d) => s + d.score, 0);
  return { score, ...gradeFor(score), dimensions, issues };
}
