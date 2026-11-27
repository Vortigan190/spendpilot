import "server-only";
import { stripe, stripeConfigured } from "@/server/billing/stripe";
import { db } from "@/server/lib/db";
import { pickNewOwner } from "@/server/team/rules";
import type { Identity } from "./identity";

// Clerk → SpendPilot. Clerk owns the person (name, emails, account); we own
// their memberships. Both handlers are safe to run twice: Clerk retries.

/** user.updated: keep name and email on every membership in step with Clerk. */
export async function syncMemberships(identity: Identity): Promise<number> {
  const data = {
    ...(identity.email && { email: identity.email }),
    ...(identity.name && { name: identity.name }),
  };
  if (!Object.keys(data).length) return 0;
  const { count } = await db.member.updateMany({ where: { clerkUserId: identity.userId }, data });
  return count;
}

export interface RemovalResult {
  removed: number;
  ownershipTransferred: number;
  workspacesClosed: number;
}

/**
 * user.deleted: the person is gone, so are their memberships. A workspace they
 * owned passes to the longest-standing admin (then editor, then viewer); one
 * with nobody left is closed, and its paid plan cancelled so billing stops.
 */
export async function removeClerkUser(userId: string): Promise<RemovalResult> {
  const result: RemovalResult = { removed: 0, ownershipTransferred: 0, workspacesClosed: 0 };
  const memberships = await db.member.findMany({ where: { clerkUserId: userId } });

  for (const m of memberships) {
    const others = await db.member.findMany({
      where: { organizationId: m.organizationId, id: { not: m.id } },
      select: { id: true, role: true, createdAt: true },
    });

    if (!others.length) {
      const org = await db.organization.findUnique({
        where: { id: m.organizationId },
        select: { stripeSubscriptionId: true },
      });
      if (org?.stripeSubscriptionId && stripeConfigured()) await cancelBilling(org.stripeSubscriptionId);
      await db.organization.deleteMany({ where: { id: m.organizationId } }); // cascades to everything in it
      result.workspacesClosed++;
      continue;
    }

    const heir = m.role === "OWNER" && !others.some((o) => o.role === "OWNER") ? pickNewOwner(others) : null;
    await db.$transaction(async (tx) => {
      if (heir) await tx.member.update({ where: { id: heir.id }, data: { role: "OWNER" } });
      await tx.member.delete({ where: { id: m.id } });
      await tx.auditLog.create({
        data: {
          organizationId: m.organizationId,
          actorName: m.name ?? m.email,
          action: "member.account_deleted",
          entityType: "member",
          entityId: m.id,
          metadata: { email: m.email, role: m.role, newOwnerId: heir?.id ?? null },
        },
      });
    });
    result.removed++;
    if (heir) result.ownershipTransferred++;
  }
  return result;
}

async function cancelBilling(subscriptionId: string) {
  try {
    const sub = await stripe().subscriptions.retrieve(subscriptionId);
    if (sub.status === "canceled" || sub.status === "incomplete_expired") return;
    await stripe().subscriptions.cancel(subscriptionId);
  } catch (err) {
    if ((err as { code?: string }).code === "resource_missing") return;
    throw err; // the webhook answers 500 and Clerk retries later
  }
}
