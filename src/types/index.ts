// Shared domain types. Kept free of Prisma imports so client components and
// pure services can use them without pulling the database client.

export const BILLING_CYCLES = [
  "MONTHLY",
  "QUARTERLY",
  "SEMI_ANNUAL",
  "ANNUAL",
  "ONE_TIME",
  "USAGE_BASED",
  "CUSTOM",
] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SUBSCRIPTION_STATUSES = [
  "ACTIVE",
  "TRIAL",
  "PAST_DUE",
  "CANCELLED",
  "PAUSED",
  "PENDING_REVIEW",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** How a subscription is cancelled when the time comes. */
export const CANCEL_METHODS = ["PORTAL", "EMAIL", "PEC", "LETTER", "OTHER"] as const;
export type CancelMethod = (typeof CANCEL_METHODS)[number];

/** "Do you still use it?": the owner's answer. */
export const USAGE_LEVELS = ["ACTIVE", "LOW", "NONE"] as const;
export type UsageLevel = (typeof USAGE_LEVELS)[number];

export const ROLES = ["OWNER", "ADMIN", "MANAGER", "EDITOR", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

/**
 * FREE = no paid plan yet (or it lapsed): the app asks to choose one first.
 * SOLO/STARTER/PRO are self-serve through Stripe; ULTRA is sold by contact and set by hand.
 */
export type Plan = "FREE" | "SOLO" | "STARTER" | "PRO" | "ULTRA";

/** Minimal shape the spend / health services need. */
export interface SpendItem {
  id: string;
  name: string;
  amount: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  createdAt: Date;
  cancelledAt: Date | null;
  archivedAt: Date | null;
  nextRenewalDate: Date | null;
  reviewedAt: Date | null;
  ownerId: string | null;
  categoryId: string | null;
}

/** Subscription as sent to the UI (Decimal already converted to number). */
export interface SubscriptionDTO extends SpendItem {
  /** Days of notice before the renewal by which cancellation must be given. 0 = none known. */
  noticeDays: number;
  cancelMethod: CancelMethod | null;
  usageLevel: UsageLevel | null;
  usageCheckedAt: Date | null;
  vendor: string | null;
  logoUrl: string | null;
  website: string | null;
  currency: string;
  lastPaymentDate: Date | null;
  categoryName: string | null;
  categoryColor: string | null;
  ownerName: string | null;
  cancellationUrl: string | null;
  loginUrl: string | null;
  accountEmail: string | null;
  seats: number | null;
  seatsUsed: number | null;
  notes: string | null;
  source: string;
  confidence: number | null;
  tags: string[];
  monthlyCost: number;
}

export interface CategoryDTO {
  id: string;
  name: string;
  color: string;
  icon: string | null;
}

export interface MemberDTO {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  avatarUrl: string | null;
}
