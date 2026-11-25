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
  | "slack";

const STARTER: Feature[] = ["emailScanner", "renewalAlerts", "teamOwnership", "healthScore"];
const PRO: Feature[] = [...STARTER, "invoiceStorage", "bankStatements", "priceHikes", "reports", "api", "slack"];

export const PLAN_FEATURES: Record<Plan, readonly Feature[]> = {
  FREE: [],
  STARTER,
  PRO,
};

export const PLAN_LIMITS: Record<Plan, { subscriptions: number; users: number }> = {
  FREE: { subscriptions: 5, users: 1 },
  STARTER: { subscriptions: Infinity, users: 30 },
  PRO: { subscriptions: Infinity, users: 150 },
};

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
};

const ORDER: Plan[] = ["FREE", "STARTER", "PRO"];

export function hasFeature(plan: Plan, feature: Feature): boolean {
  return PLAN_FEATURES[plan].includes(feature);
}

/** Cheapest plan that includes the feature. */
export function requiredPlan(feature: Feature): Plan {
  return ORDER.find((p) => hasFeature(p, feature)) ?? "PRO";
}

export const planName = (plan: Plan) => plan.charAt(0) + plan.slice(1).toLowerCase();

const PLURAL_LABELS = new Set<Feature>(["renewalAlerts"]);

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
