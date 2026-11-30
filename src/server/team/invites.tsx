import "server-only";
import { render } from "@react-email/render";
import TeamInviteEmail, { inviteSubject } from "../../../emails/team-invite";
import type { Role } from "@/generated/prisma/client";
import type { Plan } from "@/types";
import { db } from "@/server/lib/db";
import { currentLocale } from "@/i18n/server";
import { env } from "@/server/lib/env";
import { sendEmail } from "@/server/lib/mailer";
import { audit } from "@/server/services/subscriptions";
import { displayName, inviteEmailMatches, type Identity } from "@/server/auth/identity";
import { canInviteAs, INVITE_TTL_DAYS, seatCheck } from "./rules";
import { hashInviteToken, newInviteToken } from "./tokens";

type Actor = { id: string; role: Role; name: string | null; email: string };
type InvitableRole = "ADMIN" | "MANAGER" | "EDITOR" | "VIEWER";

const inviteUrl = (token: string) => `${env.NEXT_PUBLIC_APP_URL}/invite/${token}`;
const expiry = () => new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);

/** Invites not yet accepted, revoked or expired: they hold a seat. */
export const pendingWhere = (orgId: string) => ({
  organizationId: orgId,
  acceptedAt: null,
  revokedAt: null,
  expiresAt: { gt: new Date() },
});

/** Seats the plan counts: the accountant is a guest and holds none. */
export async function seatsUsed(orgId: string) {
  const [members, pending] = await Promise.all([
    db.member.count({ where: { organizationId: orgId, isAccountant: false } }),
    db.invitation.count({ where: { ...pendingWhere(orgId), isAccountant: false } }),
  ]);
  return { members, pending, used: members + pending };
}

async function sendInviteEmail(orgName: string, actor: Actor, email: string, role: InvitableRole, token: string) {
  const props = {
    // The invitee has no language yet: the email goes out in the inviter's.
    locale: await currentLocale(),
    appUrl: env.NEXT_PUBLIC_APP_URL,
    orgName,
    inviterName: actor.name ?? actor.email,
    role,
    inviteUrl: inviteUrl(token),
    expiresInDays: INVITE_TTL_DAYS,
  };
  const element = <TeamInviteEmail {...props} />;
  return sendEmail({
    to: email,
    subject: inviteSubject(props),
    html: await render(element),
    text: await render(element, { plainText: true }),
    idempotencyKey: `invite:${hashInviteToken(token)}`,
  });
}

export type InviteResult = {
  created: { email: string; url: string; delivered: boolean }[];
  /** `code` lets the page say why in the reader's language. */
  skipped: { email: string; reason: string; code: "member" | "pending" | "invalid" }[];
};

export async function createInvites(
  org: { id: string; name: string; plan: Plan },
  actor: Actor,
  emails: string[],
  role: InvitableRole,
  /** The accountant comes in read-only and outside the seat count. */
  isAccountant = false,
): Promise<InviteResult> {
  if (isAccountant && role !== "VIEWER") throw new Error("The accountant is read-only: invite them as a viewer.");
  const allowed = canInviteAs(actor, role);
  if (!allowed.ok) throw new Error(allowed.reason);

  const [members, pending] = await Promise.all([
    db.member.findMany({ where: { organizationId: org.id }, select: { email: true } }),
    db.invitation.findMany({ where: pendingWhere(org.id), select: { email: true } }),
  ]);
  const memberEmails = new Set(members.map((m) => m.email.toLowerCase()));
  const pendingEmails = new Set(pending.map((p) => p.email.toLowerCase()));

  const skipped: InviteResult["skipped"] = [];
  const toInvite = emails.filter((e) => {
    if (memberEmails.has(e)) skipped.push({ email: e, reason: "Already on the team", code: "member" });
    else if (pendingEmails.has(e)) skipped.push({ email: e, reason: "Already invited (use Resend)", code: "pending" });
    else return true;
    return false;
  });

  if (!isAccountant) {
    const counted = await seatsUsed(org.id);
    const seats = seatCheck(org.plan, counted.used, toInvite.length);
    if (!seats.ok) throw new Error(seats.reason);
  }

  const created: InviteResult["created"] = [];
  for (const email of toInvite) {
    const { token, hash } = newInviteToken();
    const invite = await db.invitation.create({
      data: { organizationId: org.id, email, role, isAccountant, tokenHash: hash, invitedById: actor.id, expiresAt: expiry() },
    });
    const sent = await sendInviteEmail(org.name, actor, email, role, token);
    await audit(org.id, actor.id, "member.invited", "invitation", invite.id, { email, role, ...(isAccountant && { accountant: true }) });
    created.push({ email, url: inviteUrl(token), delivered: sent.delivered });
  }
  return { created, skipped };
}

/** New link (the old one stops working) and a fresh 7 days. */
export async function resendInvite(orgId: string, orgName: string, actor: Actor, inviteId: string) {
  const invite = await db.invitation.findFirst({
    where: { id: inviteId, organizationId: orgId, acceptedAt: null, revokedAt: null },
  });
  if (!invite) throw new Error("Invite not found or already used");
  const allowed = canInviteAs(actor, invite.role);
  if (!allowed.ok) throw new Error(allowed.reason);

  const { token, hash } = newInviteToken();
  await db.invitation.update({ where: { id: invite.id }, data: { tokenHash: hash, expiresAt: expiry() } });
  const sent = await sendInviteEmail(orgName, actor, invite.email, invite.role as InvitableRole, token);
  await audit(orgId, actor.id, "member.invite_resent", "invitation", invite.id, { email: invite.email });
  return { email: invite.email, url: inviteUrl(token), delivered: sent.delivered };
}

/** The invite behind a link, if it can still be used. */
export async function findUsableInvite(token: string) {
  if (!token || token.length > 200) return null;
  const invite = await db.invitation.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { organization: { select: { id: true, name: true } }, invitedBy: { select: { name: true, email: true } } },
  });
  if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt <= new Date()) return null;
  return invite;
}

/**
 * Turns an invite into a membership (or links an existing member with that email).
 * With an `identity` (Clerk), the invite's address must be one of its verified emails.
 */
export async function acceptInvite(token: string, name: string | null, identity?: Identity): Promise<string> {
  const invite = await findUsableInvite(token);
  if (!invite) throw new Error("This invite link is no longer valid.");
  if (identity && !inviteEmailMatches(invite.email, identity.verifiedEmails)) {
    throw new Error(`This invite is for ${invite.email}.`);
  }

  const locale = await currentLocale();
  return db.$transaction(async (tx) => {
    // Claim the invite first: a second click on the same link finds it used.
    const claimed = await tx.invitation.updateMany({
      where: { id: invite.id, acceptedAt: null },
      data: { acceptedAt: new Date() },
    });
    if (!claimed.count) throw new Error("This invite link was already used.");

    const existing = await tx.member.findFirst({
      where: { organizationId: invite.organizationId, email: { equals: invite.email, mode: "insensitive" } },
    });
    const member = existing
      ? identity && existing.clerkUserId !== identity.userId
        ? await tx.member.update({ where: { id: existing.id }, data: { clerkUserId: identity.userId } })
        : existing
      : await tx.member.create({
          data: {
            organizationId: invite.organizationId,
            email: invite.email,
            name: name?.trim() || (identity ? displayName(identity) : invite.email.split("@")[0]),
            role: invite.role,
            isAccountant: invite.isAccountant,
            locale,
            // DEMO: no external identity, so a placeholder.
            clerkUserId: identity?.userId ?? `invite_${invite.id}`,
          },
        });
    await tx.auditLog.create({
      data: {
        organizationId: invite.organizationId,
        memberId: member.id,
        actorName: member.name ?? member.email,
        action: "member.joined",
        entityType: "member",
        entityId: member.id,
        metadata: { via: "invite", role: invite.role },
      },
    });
    return member.id;
  });
}
