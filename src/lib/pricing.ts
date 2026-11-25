// Pricing table (spec §1.3). Shared by the landing page and /pricing.

export interface PricingPlan {
  key: "FREE" | "STARTER" | "PRO";
  name: string;
  monthly: number;
  annual: number; // billed once a year
  blurb: string;
  limits: string[];
  features: string[];
  cta: string;
  featured?: boolean;
}

export const PLANS: PricingPlan[] = [
  {
    key: "FREE",
    name: "Free",
    monthly: 0,
    annual: 0,
    blurb: "See if it's worth it.",
    limits: ["5 subscriptions", "1 user"],
    features: ["Manual entry", "Basic dashboard"],
    cta: "Start free",
  },
  {
    key: "STARTER",
    name: "Starter",
    monthly: 19,
    annual: 190,
    blurb: "For teams that want the full picture.",
    limits: ["Unlimited subscriptions", "Up to 30 users"],
    features: ["Email scanner", "Full dashboard", "Renewal alerts", "Team ownership", "Health score"],
    cta: "Start with Starter",
    featured: true,
  },
  {
    key: "PRO",
    name: "Pro",
    monthly: 29,
    annual: 290,
    blurb: "For teams that close the books on it.",
    limits: ["Unlimited subscriptions", "Up to 150 users"],
    features: [
      "Everything in Starter",
      "Invoice storage",
      "Bank statement scan",
      "Price hike detection",
      "Monthly PDF reports",
      "API access",
      "Slack integration",
      "Priority support",
    ],
    cta: "Start with Pro",
  },
];
