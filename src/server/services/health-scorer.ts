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
  title: string;
  suggestion: string;
  subscriptionIds: string[];
}

export interface HealthDimension {
  key: "ownership" | "renewals" | "duplicates" | "trend" | "completeness";
  label: string;
  score: number;
  max: number;
}

export type Grade = "A+" | "A" | "B" | "C" | "D";

export interface HealthReport {
  score: number;
  grade: Grade;
  tone: "green" | "yellow" | "orange" | "red";
  headline: string;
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

export function gradeFor(score: number): Pick<HealthReport, "grade" | "tone" | "headline"> {
  if (score >= 90) return { grade: "A+", tone: "green", headline: "Your SaaS stack is well managed" };
  if (score >= 80)
    return { grade: "A", tone: "green", headline: "Looking good, minor improvements possible" };
  if (score >= 70) return { grade: "B", tone: "yellow", headline: "Some attention needed" };
  if (score >= 60) return { grade: "C", tone: "orange", headline: "Several issues to address" };
  return { grade: "D", tone: "red", headline: "Your SaaS spending needs a review" };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function computeHealth(items: SpendItem[], now: Date = new Date()): HealthReport {
  const active = items.filter((i) => isCountedAt(i, now));

  const own = ownershipScore(active);
  const ren = renewalScore(active, now);
  const dup = duplicateScore(active, now);
  const trend = trendScore(items, now);
  const comp = completenessScore(active);

  const dimensions: HealthDimension[] = [
    { key: "ownership", label: "Ownership coverage", score: own.score, max: 25 },
    { key: "renewals", label: "Renewal awareness", score: ren.score, max: 25 },
    { key: "duplicates", label: "Duplicate tools", score: dup.score, max: 20 },
    { key: "trend", label: "Spend trend", score: trend.score, max: 15 },
    { key: "completeness", label: "Data completeness", score: comp.score, max: 15 },
  ];

  const issues: HealthIssue[] = [];
  if (ren.unreviewed.length > 0) {
    issues.push({
      kind: "RENEWAL_UNREVIEWED",
      severity: ren.urgent.length > 0 ? "critical" : "warning",
      title: `${plural(ren.unreviewed.length, "renewal")} in the next 30 days nobody has reviewed`,
      suggestion:
        "Open each one and decide: keep, downgrade, or cancel. Mark it reviewed so the team knows.",
      subscriptionIds: ren.unreviewed.map((i) => i.id),
    });
  }
  for (const g of dup.open) {
    issues.push({
      kind: "DUPLICATE",
      severity: "warning",
      title: `You pay for ${g.items.length} ${g.label.toLowerCase()} tools: ${g.items.map((i) => i.name).join(", ")}`,
      suggestion: "Pick one, move the team over, and cancel the rest before their next renewal.",
      subscriptionIds: g.items.map((i) => i.id),
    });
  }
  if (own.unowned.length > 0) {
    issues.push({
      kind: "NO_OWNER",
      severity: own.score === 0 ? "critical" : "warning",
      title: `${plural(own.unowned.length, "subscription")} without an owner`,
      suggestion: "Assign someone who can answer: do we still need this, and who can cancel it?",
      subscriptionIds: own.unowned.map((i) => i.id),
    });
  }
  if (trend.growth > 0.2) {
    issues.push({
      kind: "SPEND_SPIKE",
      severity: "warning",
      title: `Spend grew ${Math.round(trend.growth * 100)}% month over month`,
      suggestion: "Check what was added or what changed price this month.",
      subscriptionIds: [],
    });
  }
  if (comp.incomplete.length > 0) {
    issues.push({
      kind: "INCOMPLETE_DATA",
      severity: "info",
      title: `${plural(comp.incomplete.length, "subscription")} missing amount, category or renewal date`,
      suggestion: "Fill in the gaps so alerts and totals stay accurate.",
      subscriptionIds: comp.incomplete.map((i) => i.id),
    });
  }

  const score = dimensions.reduce((s, d) => s + d.score, 0);
  return { score, ...gradeFor(score), dimensions, issues };
}
