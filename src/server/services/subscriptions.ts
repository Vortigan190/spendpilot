import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/lib/db";
import type { SubscriptionDTO } from "@/types";
import { toMonthly } from "./spend";

export const subscriptionInclude = {
  category: { select: { name: true, color: true } },
  owner: { select: { name: true, email: true } },
} satisfies Prisma.SaasSubscriptionInclude;

type Row = Prisma.SaasSubscriptionGetPayload<{ include: typeof subscriptionInclude }>;

export function toDTO(s: Row): SubscriptionDTO {
  const amount = Number(s.amount);
  return {
    id: s.id,
    name: s.name,
    vendor: s.vendor,
    logoUrl: s.logoUrl,
    website: s.website,
    amount,
    currency: s.currency,
    billingCycle: s.billingCycle,
    nextRenewalDate: s.nextRenewalDate,
    lastPaymentDate: s.lastPaymentDate,
    categoryId: s.categoryId,
    categoryName: s.category?.name ?? null,
    categoryColor: s.category?.color ?? null,
    ownerId: s.ownerId,
    ownerName: s.owner ? (s.owner.name ?? s.owner.email) : null,
    status: s.status,
    cancellationUrl: s.cancellationUrl,
    noticeDays: s.noticeDays,
    cancelMethod: s.cancelMethod,
    usageLevel: s.usageLevel,
    usageCheckedAt: s.usageCheckedAt,
    loginUrl: s.loginUrl,
    accountEmail: s.accountEmail,
    seats: s.seats,
    seatsUsed: s.seatsUsed,
    notes: s.notes,
    reviewedAt: s.reviewedAt,
    cancelledAt: s.cancelledAt,
    source: s.source,
    confidence: s.confidence,
    tags: s.tags,
    createdAt: s.createdAt,
    archivedAt: s.archivedAt,
    monthlyCost: toMonthly(amount, s.billingCycle),
  };
}

/** Every non-archived subscription of an organization, as DTOs. */
export async function listOrgSubscriptions(organizationId: string): Promise<SubscriptionDTO[]> {
  const rows = await db.saasSubscription.findMany({
    where: { organizationId, archivedAt: null },
    include: subscriptionInclude,
    orderBy: { name: "asc" },
  });
  return rows.map(toDTO);
}

/** Append-only audit trail for every state change (event log). */
export async function audit(
  organizationId: string,
  memberId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Prisma.InputJsonValue,
  /** Who acted when it wasn't a member: "API · Accounting". */
  actorName?: string,
) {
  // The name is copied so the entry still says who it was after they leave.
  const actor = memberId ? await db.member.findUnique({ where: { id: memberId }, select: { name: true, email: true } }) : null;
  await db.auditLog.create({
    data: { organizationId, memberId, actorName: actor ? (actor.name ?? actor.email) : (actorName ?? null), action, entityType, entityId, metadata },
  });
}
