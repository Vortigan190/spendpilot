// Pricing table (spec §1.3). Shared by the landing page and /pricing.

import { COMPANY, type Company } from "./company";
import type { SelfServePlan } from "./plans";

export interface PricingPlan {
  key: SelfServePlan;
  name: string;
  monthly: number;
  annual: number; // billed once a year
  /** The rest are message keys under "plans" in messages/*.json. */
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
    blurb: "soloBlurb",
    limits: ["lim5subs", "lim1user"],
    features: ["fManual", "fBasicDash", "fExpensesBasic", "fCalendarView"],
    cta: "soloCta",
  },
  {
    key: "STARTER",
    name: "Starter",
    monthly: 19,
    annual: 190,
    blurb: "starterBlurb",
    limits: ["limUnlimited", "lim30"],
    features: ["fScanner", "fFullDash", "fAlerts", "fOwnership", "fHealth", "fForecast", "fRequests", "fCalendarSync", "fAudit"],
    cta: "starterCta",
    featured: true,
  },
  {
    key: "PRO",
    name: "Pro",
    monthly: 29,
    annual: 290,
    blurb: "proBlurb",
    limits: ["limUnlimited", "lim150"],
    features: ["fEverythingStarter", "fInvoices", "fStatements", "fPriceHikes", "fReports", "fApi", "fSlack", "fSupport"],
    cta: "proCta",
  },
];

/** Above Pro's 150 people: sold by contact, with a contract instead of checkout. */
export const ULTRA = {
  name: "Ultra",
  blurb: "ultraBlurb",
  limits: ["limUnlimited", "limOver150"],
  features: ["fEverythingPro", "fContract", "fOnboarding"],
  cta: "ultraCta",
} as const;

/**
 * Where Ultra requests go: NEXT_PUBLIC_SALES_EMAIL if it is set in Vercel,
 * otherwise the company's own address in src/lib/company.ts. With neither, the
 * card says contact details are coming.
 */
export function ultraContactHref(company: Pick<Company, "email"> = COMPANY): string | null {
  const email = process.env.NEXT_PUBLIC_SALES_EMAIL?.trim() || company.email.trim();
  return email ? `mailto:${email}?subject=${encodeURIComponent("SpendPilot Ultra")}` : null;
}
