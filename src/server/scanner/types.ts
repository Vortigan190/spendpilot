import type { BillingCycle } from "@/types";

/** An email reduced to what detection needs. Never persisted. */
export interface RawEmail {
  id: string; // provider message id
  from: string; // "Slack <feedback@slack.com>"
  subject: string;
  date: Date;
  body: string; // plain text (HTML already stripped)
}

/** Structured data extracted from one receipt. This is all that is kept. */
export interface Detection {
  serviceName: string;
  amount: number;
  currency: string; // ISO 4217
  billingCycle: BillingCycle;
  nextRenewal: Date | null;
  accountEmail: string | null;
  cancellationUrl: string | null;
  confidence: number; // 0-1
  emailId: string;
  emailDate: Date;
}

export interface EmailSource {
  /** Candidate receipt emails received since `since`, newest first, at most `max`. */
  listCandidates(since: Date, max: number): Promise<RawEmail[]>;
}

export interface Detector {
  readonly name: "claude" | "rules";
  detect(email: RawEmail): Promise<Detection | null>;
}
