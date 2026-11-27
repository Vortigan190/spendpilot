// What each plan includes (spec §1.3). Shared by the server (enforcement)
// and the UI (upgrade prompts), so both always agree.
import type { Plan } from "@/types";

export type Feature =
  | "emailScanner"
  | "renewalAlerts"
  | "teamOwnership"
  | "healthScore"
  | "invoiceStorage"
  | "bankStatements"
  | "priceHikes"
  | "reports"
  | "api"
  | "slack"
  | "forecast"
  | "auditLog"
  | "requests"
  | "calendarSync";

// Forecast and activity log: the Business Expense Intelligence spec puts them
// on its middle plan (hasForecast, auditLogDays), which is Starter here.
// Purchase requests need a team, and the calendar feed goes with the renewal
// alerts: both start on Starter (Solo is one person, and sees the calendar page).
const STARTER: Feature[] = ["emailScanner", "renewalAlerts", "teamOwnership", "healthScore", "forecast", "auditLog", "requests", "calendarSync"];
const PRO: Feature[] = [...STARTER, "invoiceStorage", "bankStatements", "priceHikes", "reports", "api", "slack"];

export const PLAN_FEATURES: Record<Plan, readonly Feature[]> = {
  FREE: [],
  SOLO: [],
  STARTER,
  PRO,
  ULTRA: PRO,
};

/** `expensesPerMonth` counts expenses added in a calendar month (not their date). */
/** `suppliers` counts suppliers that aren't archived. */
export const PLAN_LIMITS: Record<
  Plan,
  {
    subscriptions: number;
    users: number;
    expensesPerMonth: number;
    suppliers: number;
    budgets: number;
    /** Questions to the assistant per calendar month, for the whole workspace. */
    aiQuestionsPerMonth: number;
    /** How far back the activity log reaches. Older entries are kept, just not shown. */
    auditLogDays: number;
  }
> = {
  // no plan: nothing until one is chosen
  FREE: { subscriptions: 0, users: 1, expensesPerMonth: 0, suppliers: 0, budgets: 0, aiQuestionsPerMonth: 0, auditLogDays: 0 },
  SOLO: { subscriptions: 5, users: 1, expensesPerMonth: 100, suppliers: 25, budgets: 3, aiQuestionsPerMonth: 20, auditLogDays: 0 },
  STARTER: { subscriptions: Infinity, users: 30, expensesPerMonth: 500, suppliers: 100, budgets: 15, aiQuestionsPerMonth: 100, auditLogDays: 90 },
  PRO: { subscriptions: Infinity, users: 150, expensesPerMonth: Infinity, suppliers: Infinity, budgets: Infinity, aiQuestionsPerMonth: 500, auditLogDays: 365 },
  // Ultra is a contract: a high ceiling rather than none, so a runaway script can't run up the bill.
  ULTRA: { subscriptions: Infinity, users: Infinity, expensesPerMonth: Infinity, suppliers: Infinity, budgets: Infinity, aiQuestionsPerMonth: 5000, auditLogDays: 365 },
};

/** Plans bought through Stripe checkout. ULTRA goes through sales. */
export const SELF_SERVE_PLANS = ["SOLO", "STARTER", "PRO"] as const satisfies readonly Plan[];
export type SelfServePlan = (typeof SELF_SERVE_PLANS)[number];

/** No plan yet (new workspace, or the subscription ended): the app asks to choose one. */
export const needsPlan = (plan: Plan) => plan === "FREE";

export const FEATURE_LABEL: Record<Feature, string> = {
  emailScanner: "The email scanner",
  renewalAlerts: "Renewal alerts",
  teamOwnership: "Team ownership",
  healthScore: "The health score",
  invoiceStorage: "Invoice storage",
  bankStatements: "Bank statement scanning",
  priceHikes: "Price hike detection",
  reports: "Monthly reporting",
  api: "API access",
  slack: "The Slack integration",
  forecast: "The spending forecast",
  auditLog: "The activity log",
  requests: "Purchase requests",
  calendarSync: "The calendar feed",
};

const ORDER: Plan[] = ["FREE", "SOLO", "STARTER", "PRO", "ULTRA"];

export function hasFeature(plan: Plan, feature: Feature): boolean {
  return PLAN_FEATURES[plan].includes(feature);
}

/** Cheapest plan that includes the feature. */
export function requiredPlan(feature: Feature): Plan {
  return ORDER.find((p) => hasFeature(p, feature)) ?? "PRO";
}

export const planName = (plan: Plan) => (plan === "FREE" ? "No plan" : plan.charAt(0) + plan.slice(1).toLowerCase());

/** Every plan that includes the feature (e.g. which orgs a cron job should visit). */
export const plansWith = (feature: Feature): Plan[] => ORDER.filter((p) => hasFeature(p, feature));

const PLURAL_LABELS = new Set<Feature>(["renewalAlerts", "requests"]);

/** "Renewal alerts are…", "Purchase requests are…": features named in the plural. */
export const isPluralFeature = (feature: Feature) => PLURAL_LABELS.has(feature);

export function upgradeMessage(feature: Feature): string {
  const plan = requiredPlan(feature);
  const verb = PLURAL_LABELS.has(feature) ? "are" : "is";
  return `${FEATURE_LABEL[feature]} ${verb} on the ${planName(plan)}${plan === "STARTER" ? " and Pro" : ""} plan${plan === "STARTER" ? "s" : ""}.`;
}

export function isUpgrade(from: Plan, to: Plan): boolean {
  return ORDER.indexOf(to) > ORDER.indexOf(from);
}

/** What a plan change would break: more tools or people than the new plan allows. */
export function overLimits(plan: Plan, usage: { subscriptions: number; users: number }) {
  const limits = PLAN_LIMITS[plan];
  return {
    subscriptions: usage.subscriptions > limits.subscriptions,
    users: usage.users > limits.users,
  };
}
