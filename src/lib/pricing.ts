// Pricing table (spec §1.3). Shared by the landing page and /pricing.

import type { SelfServePlan } from "./plans";

export interface PricingPlan {
  key: SelfServePlan;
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
    key: "SOLO",
    name: "Solo",
    monthly: 9,
    annual: 90,
    blurb: "For one person keeping track.",
    limits: ["5 subscriptions", "1 user"],
    features: ["Manual entry", "Basic dashboard"],
    cta: "Start with Solo",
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

/** Above Pro's 150 people: sold by contact, with a contract instead of checkout. */
export const ULTRA = {
  name: "Ultra",
  blurb: "For companies with more than 150 people.",
  limits: ["Unlimited subscriptions", "More than 150 users"],
  features: ["Everything in Pro", "Annual contract and invoicing", "Onboarding call"],
  cta: "Contact us",
} as const;

/**
 * Where Ultra requests go: NEXT_PUBLIC_SALES_EMAIL, set in Vercel (no address
 * lives in the code). Without it the card says contact details are coming.
 */
export function ultraContactHref(): string | null {
  const email = process.env.NEXT_PUBLIC_SALES_EMAIL?.trim();
  return email ? `mailto:${email}?subject=${encodeURIComponent("SpendPilot Ultra")}` : null;
}
