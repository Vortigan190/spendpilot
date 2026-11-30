import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { emailConfigured } from "@/server/lib/mailer";
import { PLAN_LIMITS } from "@/lib/plans";
import { listOrgSubscriptions, audit } from "@/server/services/subscriptions";
import { createInvites, pendingWhere, resendInvite, seatsUsed } from "@/server/team/invites";
import { canChangeRole, canRemove, INVITABLE_ROLES, parseInviteEmails } from "@/server/team/rules";
import { round2, toMonthly } from "@/server/services/spend";
import { inCurrency } from "@/lib/fx";
import { getRates } from "@/server/fx/rates";
import { ROLES } from "@/types";
import { adminProcedure, protectedProcedure, router, type Context } from "../trpc";
import { msgIn, serverMsg } from "@/server/lib/server-messages";

const bad = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });
const forbidden = (message: string) => new TRPCError({ code: "FORBIDDEN", message });

async function memberOf(db: Context["db"], orgId: string, id: string) {
  const m = await db.member.findFirst({ where: { id, organizationId: orgId } });
  if (!m) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("memberNotFound") });
  return m;
}

const actorOf = (ctx: { member: { id: string; role: (typeof ROLES)[number]; name: string | null; email: string } }) => ({
  id: ctx.member.id,
  role: ctx.member.role,
  name: ctx.member.name,
  email: ctx.member.email,
});

export const teamRouter = router({
  overview: protectedProcedure.query(async ({ ctx }) => {
    const [members, subs, invites, seats, contracts] = await Promise.all([
      ctx.db.member.findMany({
        where: { organizationId: ctx.orgId },
        select: { id: true, name: true, email: true, role: true, isAccountant: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      listOrgSubscriptions(ctx.orgId),
      ctx.db.invitation.findMany({
        where: pendingWhere(ctx.orgId),
        select: { id: true, email: true, role: true, isAccountant: true, expiresAt: true, createdAt: true, invitedBy: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }),
      seatsUsed(ctx.orgId),
      ctx.db.contract.findMany({ where: { organizationId: ctx.orgId, ownerId: { not: null } }, select: { ownerId: true } }),
    ]);
    const currency = ctx.member.organization.currency;
    // What each person's tools cost a month, in the workspace's currency.
    const active = inCurrency(subs.filter((s) => ["ACTIVE", "TRIAL", "PAST_DUE"].includes(s.status)), currency, await getRates()).rows.map((s) => ({
      ...s,
      monthlyCost: toMonthly(s.amount, s.billingCycle),
    }));
    const isAdmin = ctx.member.role === "OWNER" || ctx.member.role === "ADMIN";
    return {
      currency,
      me: { id: ctx.member.id, role: ctx.member.role },
      seats: { used: seats.used, limit: PLAN_LIMITS[ctx.member.organization.plan].users },
      emailConfigured: emailConfigured(),
      members: members.map((m) => {
        const owned = active.filter((s) => s.ownerId === m.id);
        return {
          ...m,
          toolCount: owned.length,
          monthly: round2(owned.reduce((sum, s) => sum + s.monthlyCost, 0)),
          contractCount: contracts.filter((c) => c.ownerId === m.id).length,
        };
      }),
      unowned: {
        count: active.filter((s) => !s.ownerId).length,
        monthly: round2(active.filter((s) => !s.ownerId).reduce((sum, s) => sum + s.monthlyCost, 0)),
      },
      // Only admins see who's been invited.
      invites: isAdmin ? invites : [],
    };
  }),

  /** One member's tools ("My tools" when it's you). */
  memberTools: protectedProcedure.input(z.object({ memberId: z.string().cuid() })).query(async ({ ctx, input }) => {
    const m = await memberOf(ctx.db, ctx.orgId, input.memberId);
    const subs = (await listOrgSubscriptions(ctx.orgId)).filter((s) => s.ownerId === m.id && s.status !== "PENDING_REVIEW");
    const active = subs.filter((s) => ["ACTIVE", "TRIAL", "PAST_DUE"].includes(s.status));
    return {
      member: { id: m.id, name: m.name, email: m.email, role: m.role, createdAt: m.createdAt },
      isMe: m.id === ctx.member.id,
      subscriptions: subs,
      monthly: round2(active.reduce((sum, s) => sum + s.monthlyCost, 0)),
    };
  }),

  invite: adminProcedure
    .input(z.object({ emails: z.string().max(5000), role: z.enum(INVITABLE_ROLES), accountant: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      const { valid, invalid } = parseInviteEmails(input.emails);
      if (!valid.length) throw bad(invalid.length ? `Not an email: ${invalid.join(", ")}` : "Add at least one email.");
      if (valid.length > 50) throw bad("Invite up to 50 people at a time.");
      try {
        // The accountant is read-only whatever the form says.
        const res = await createInvites(ctx.member.organization, actorOf(ctx), valid, input.accountant ? "VIEWER" : input.role, !!input.accountant);
        return { ...res, skipped: [...res.skipped, ...invalid.map((email) => ({ email, reason: "Not a valid email", code: "invalid" as const }))] };
      } catch (err) {
        throw forbidden(err instanceof Error ? err.message : "Couldn't send invites");
      }
    }),

  resendInvite: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    try {
      return await resendInvite(ctx.orgId, ctx.member.organization.name, actorOf(ctx), input.id);
    } catch (err) {
      throw bad(err instanceof Error ? err.message : "Couldn't resend");
    }
  }),

  revokeInvite: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const res = await ctx.db.invitation.updateMany({
      where: { id: input.id, organizationId: ctx.orgId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!res.count) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("inviteNotFound") });
    await audit(ctx.orgId, ctx.member.id, "member.invite_revoked", "invitation", input.id);
    return { ok: true };
  }),

  updateRole: adminProcedure
    .input(z.object({ memberId: z.string().cuid(), role: z.enum(ROLES) }))
    .mutation(async ({ ctx, input }) => {
      const target = await memberOf(ctx.db, ctx.orgId, input.memberId);
      if (target.isAccountant) throw bad(await serverMsg("accountantRoleLocked"));
      const verdict = canChangeRole(ctx.member, target, input.role);
      if (!verdict.ok) throw forbidden(verdict.reason);

      if (input.role === "OWNER") {
        // Ownership transfer: exactly one owner at all times.
        await ctx.db.$transaction([
          ctx.db.member.update({ where: { id: target.id }, data: { role: "OWNER" } }),
          ctx.db.member.update({ where: { id: ctx.member.id }, data: { role: "ADMIN" } }),
        ]);
      } else {
        await ctx.db.member.update({ where: { id: target.id }, data: { role: input.role } });
      }
      await audit(ctx.orgId, ctx.member.id, "member.role_changed", "member", target.id, {
        from: target.role,
        to: input.role,
      });
      return { ok: true, transferred: input.role === "OWNER" };
    }),

  /**
   * Removes someone from the workspace. Their tools and contracts go to the
   * colleague named in `transferToId`; without one they stay, just without an
   * owner (the relations are SetNull) and the "no owner" alerts pick them up.
   */
  removeMember: adminProcedure
    .input(z.object({ memberId: z.string().cuid(), transferToId: z.string().cuid().nullish() }))
    .mutation(async ({ ctx, input }) => {
      const target = await memberOf(ctx.db, ctx.orgId, input.memberId);
      const verdict = canRemove(ctx.member, target);
      if (!verdict.ok) throw forbidden(verdict.reason);
      if (input.transferToId === target.id) throw bad(msgIn(ctx.locale, "handoverSelf"));
      const heir = input.transferToId ? await memberOf(ctx.db, ctx.orgId, input.transferToId) : null;

      const owned = await ctx.db.saasSubscription.count({ where: { ownerId: target.id, archivedAt: null } });
      const contracts = await ctx.db.contract.count({ where: { ownerId: target.id } });
      await ctx.db.$transaction([
        ...(heir
          ? [
              ctx.db.saasSubscription.updateMany({ where: { organizationId: ctx.orgId, ownerId: target.id }, data: { ownerId: heir.id } }),
              ctx.db.contract.updateMany({ where: { organizationId: ctx.orgId, ownerId: target.id }, data: { ownerId: heir.id } }),
            ]
          : []),
        ctx.db.member.delete({ where: { id: target.id } }),
      ]);
      if (heir && owned + contracts > 0) {
        await audit(ctx.orgId, ctx.member.id, "member.handover", "member", target.id, {
          name: target.name ?? target.email,
          count: owned + contracts,
          to: heir.name ?? heir.email,
        });
      }
      await audit(ctx.orgId, ctx.member.id, "member.removed", "member", target.id, {
        email: target.email,
        unownedTools: heir ? 0 : owned,
      });
      return {
        ok: true,
        unownedTools: heir ? 0 : owned,
        handedOver: heir ? { tools: owned, contracts, to: heir.name ?? heir.email } : null,
      };
    }),
});
