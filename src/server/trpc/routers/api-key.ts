import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { API_SCOPES, MAX_KEYS, newApiKey, RATE_LIMIT } from "@/server/api/v1";
import { assertFeature } from "@/server/billing/entitlements";
import { msgIn } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";
import { adminProcedure, router } from "../trpc";

/**
 * Keys for the public API (Pro), owners and admins only. A new key is
 * returned once, in full, by `create`; after that only its first characters.
 */
export const apiKeyRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    const keys = await ctx.db.apiKey.findMany({
      where: { organizationId: ctx.orgId, revokedAt: null },
      select: { id: true, name: true, prefix: true, scope: true, createdAt: true, lastUsedAt: true, createdById: true },
      orderBy: { createdAt: "desc" },
    });
    const people = await ctx.db.member.findMany({
      where: { id: { in: keys.map((k) => k.createdById).filter((id): id is string => !!id) } },
      select: { id: true, name: true, email: true },
    });
    const who = new Map(people.map((p) => [p.id, p.name ?? p.email]));
    return {
      keys: keys.map(({ createdById, ...k }) => ({ ...k, createdBy: createdById ? (who.get(createdById) ?? null) : null })),
      max: MAX_KEYS,
      rateLimit: RATE_LIMIT,
    };
  }),

  create: adminProcedure
    .input(z.object({ name: z.string().trim().min(1).max(60), scope: z.enum(API_SCOPES) }))
    .mutation(async ({ ctx, input }) => {
      assertFeature(ctx.member.organization.plan, "api", ctx.locale);
      const active = await ctx.db.apiKey.count({ where: { organizationId: ctx.orgId, revokedAt: null } });
      if (active >= MAX_KEYS) throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "apiKeyLimit", { max: MAX_KEYS }) });
      const { key, prefix, hash } = newApiKey();
      const row = await ctx.db.apiKey.create({
        data: { organizationId: ctx.orgId, name: input.name, prefix, hash, scope: input.scope, createdById: ctx.member.id },
      });
      await audit(ctx.orgId, ctx.member.id, "apiKey.created", "apiKey", row.id, { name: input.name, scope: input.scope });
      return { id: row.id, key };
    }),

  /** Stops working at once; kept (revoked) so the activity log still names it. */
  revoke: adminProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const key = await ctx.db.apiKey.findFirst({ where: { id: input.id, organizationId: ctx.orgId, revokedAt: null } });
    if (!key) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "apiKeyNotFound") });
    await ctx.db.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
    await audit(ctx.orgId, ctx.member.id, "apiKey.revoked", "apiKey", key.id, { name: key.name });
    return { ok: true };
  }),
});
