import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { hasFeature } from "@/lib/plans";
import { db } from "@/server/lib/db";
import { audit } from "@/server/services/subscriptions";
import type { Plan } from "@/types";
import { comparePrices, priceIncreaseAlert, trustAutoUpdate, type PriceSnapshot } from "./price-change";

// Writes price history and raises the alert when a tracked price goes up
// (spec §1.2 "Price hike detection", Pro). Two things feed it: someone
// editing the price, and a receipt the email scanner reads.

export interface WatchedSubscription {
  id: string;
  name: string;
  amount: number;
  currency: string;
  billingCycle: PriceSnapshot["billingCycle"];
}

export interface PriceWatchResult {
  changed: boolean;
  direction: "up" | "down" | null;
  /** The alert was raised (an increase, on a plan that includes price alerts). */
  alerted: boolean;
  /** The tracked amount was moved to the price on the receipt. */
  tracked: boolean;
}

const NOTHING: PriceWatchResult = { changed: false, direction: null, alerted: false, tracked: false };

async function raiseAlert(
  orgId: string,
  plan: Plan,
  sub: WatchedSubscription,
  copy: ReturnType<typeof priceIncreaseAlert>,
): Promise<boolean> {
  if (!hasFeature(plan, "priceHikes")) return false;
  // Same subscription, same new price, same day: one alert, however many times we look.
  const seen = await db.alert.findFirst({
    where: { organizationId: orgId, dedupeKey: copy.dedupeKey },
    select: { id: true },
  });
  if (seen) return false;
  await db.alert.create({
    data: {
      organizationId: orgId,
      subscriptionId: sub.id,
      type: "PRICE_INCREASE",
      severity: copy.severity,
      title: copy.title,
      message: copy.message,
      copyKey: copy.copy.key,
      copyParams: copy.copy.params as Prisma.InputJsonValue,
      dedupeKey: copy.dedupeKey,
      scheduledFor: new Date(),
    },
  });
  return true;
}

/**
 * Someone changed the price by hand: record it, and say so if it went up.
 * The edit itself is already saved; this only adds history and the alert.
 */
export async function recordManualPriceChange(
  orgId: string,
  plan: Plan,
  actorId: string | null,
  sub: WatchedSubscription,
  before: PriceSnapshot,
  after: PriceSnapshot,
): Promise<PriceWatchResult> {
  await db.priceHistory.create({
    data: { subscriptionId: sub.id, amount: after.amount, currency: after.currency, billingCycle: after.billingCycle, source: "manual" },
  });
  const change = comparePrices(before, after);
  if (!change) return { ...NOTHING, changed: true };
  if (change.direction === "down") return { changed: true, direction: "down", alerted: false, tracked: false };

  const copy = priceIncreaseAlert(sub, before, after, change, {
    detectedAt: new Date(),
    source: "manual",
    tracked: true,
  });
  return { changed: true, direction: "up", alerted: await raiseAlert(orgId, plan, sub, copy), tracked: true };
}

export interface ReceiptPrice extends PriceSnapshot {
  detectedAt: Date;
  confidence: number | null;
}

/**
 * A receipt for a subscription we already track. Older receipts than the
 * price evidence we hold are ignored: a 90-day first scan would otherwise
 * read last quarter's cheaper receipt as a price cut.
 */
export async function checkReceiptPrice(
  orgId: string,
  plan: Plan,
  sub: WatchedSubscription,
  receipt: ReceiptPrice,
): Promise<PriceWatchResult> {
  const latest = await db.priceHistory.findFirst({
    where: { subscriptionId: sub.id },
    orderBy: { detectedAt: "desc" },
    select: { detectedAt: true },
  });
  if (latest && receipt.detectedAt <= latest.detectedAt) return NOTHING;

  const before: PriceSnapshot = { amount: sub.amount, currency: sub.currency, billingCycle: sub.billingCycle };
  const change = comparePrices(before, receipt);
  if (!change) return NOTHING;

  await db.priceHistory.create({
    data: {
      subscriptionId: sub.id,
      amount: receipt.amount,
      currency: receipt.currency,
      billingCycle: receipt.billingCycle,
      detectedAt: receipt.detectedAt,
      source: "email",
    },
  });

  // Only a confident, plausible reading moves the tracked price by itself.
  const tracked = trustAutoUpdate(change, receipt.confidence);
  if (tracked) {
    await db.saasSubscription.update({
      where: { id: sub.id },
      data: { amount: receipt.amount, billingCycle: receipt.billingCycle, lastPaymentDate: receipt.detectedAt },
    });
  }
  await audit(orgId, null, "subscription.price_changed", "subscription", sub.id, {
    from: sub.amount,
    to: receipt.amount,
    currency: receipt.currency,
    direction: change.direction,
    source: "email",
    tracked,
  });

  if (change.direction === "down") return { changed: true, direction: "down", alerted: false, tracked };

  const copy = priceIncreaseAlert(sub, before, receipt, change, {
    detectedAt: receipt.detectedAt,
    source: "receipt",
    tracked,
  });
  return { changed: true, direction: "up", alerted: await raiseAlert(orgId, plan, sub, copy), tracked };
}
