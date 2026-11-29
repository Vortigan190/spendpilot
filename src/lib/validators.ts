import { z } from "zod";
import { CANCEL_METHODS } from "@/types";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES } from "@/types";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullish();

const optionalUrl = z
  .string()
  .trim()
  .max(2048)
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .refine((v) => v == null || /^https?:\/\/\S+$/i.test(v), "Must start with http:// or https://");

const optionalDate = z.coerce.date().nullish();

export const subscriptionInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  vendor: optionalText(120),
  website: optionalUrl,
  amount: z.coerce.number().min(0, "Amount can't be negative").max(10_000_000),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((v) => v.toUpperCase())
    .default("EUR"),
  billingCycle: z.enum(BILLING_CYCLES),
  nextRenewalDate: optionalDate,
  lastPaymentDate: optionalDate,
  categoryId: z.string().cuid().nullish(),
  ownerId: z.string().cuid().nullish(),
  status: z.enum(SUBSCRIPTION_STATUSES).default("ACTIVE"),
  cancellationUrl: optionalUrl,
  loginUrl: optionalUrl,
  accountEmail: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullish()
    .refine((v) => v == null || z.email().safeParse(v).success, "Invalid email"),
  noticeDays: z.coerce.number().int().min(0).max(365).optional(),
  cancelMethod: z.enum(CANCEL_METHODS).nullish(),
  seats: z.coerce.number().int().min(0).max(100_000).nullish(),
  seatsUsed: z.coerce.number().int().min(0).max(100_000).nullish(),
  notes: optionalText(5000),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});

export type SubscriptionInput = z.input<typeof subscriptionInput>;

export const subscriptionUpdate = z.object({
  id: z.string().cuid(),
  data: subscriptionInput.partial(),
});

export const subscriptionFilters = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().optional(),
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  ownerId: z.string().optional(), // "none" = unowned
});

export const bulkAction = z.object({
  ids: z.array(z.string().cuid()).min(1).max(500),
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("archive") }),
    z.object({ type: z.literal("categorize"), categoryId: z.string().cuid().nullable() }),
    z.object({ type: z.literal("assignOwner"), ownerId: z.string().cuid().nullable() }),
    z.object({ type: z.literal("markReviewed") }),
  ]),
});
