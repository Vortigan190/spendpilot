import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { isLocale } from "@/i18n/config";
import { assertFeature } from "@/server/billing/entitlements";
import { slackOAuthConfigured } from "@/server/lib/env";
import { msgIn } from "@/server/lib/server-messages";
import { allowLocalWebhooks, connectSlack, sendSlackTest, type PostResult } from "@/server/slack/deliver";
import { audit } from "@/server/services/subscriptions";
import { adminProcedure, router, type Context } from "../trpc";

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };
const locale = z.string().refine(isLocale);

/** A failed post as a message the admin can act on. */
function failure(ctx: Ctx, res: Extract<PostResult, { ok: false }>): never {
  if (res.error === "invalid_url") throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "slackBadUrl") });
  if (res.error === "not_connected") throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "slackNotConnected") });
  if (res.error === "unreachable") throw new TRPCError({ code: "BAD_GATEWAY", message: msgIn(ctx.locale, "slackUnreachable") });
  throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "slackRejected", { error: res.error }) });
}

/**
 * The workspace's Slack channel (Pro). Owners and admins only: the webhook
 * URL is a secret and is never sent back, only the channel it points to.
 */
export const slackRouter = router({
  status: adminProcedure.query(async ({ ctx }) => {
    const conn = await ctx.db.slackConnection.findUnique({ where: { organizationId: ctx.orgId } });
    const by = conn?.connectedById
      ? await ctx.db.member.findUnique({ where: { id: conn.connectedById }, select: { name: true, email: true } })
      : null;
    return {
      oauth: slackOAuthConfigured(),
      allowLocal: allowLocalWebhooks(),
      connection: conn && {
        channel: conn.channel,
        teamName: conn.teamName,
        configurationUrl: conn.configurationUrl,
        locale: conn.locale,
        sendAlerts: conn.sendAlerts,
        sendDigest: conn.sendDigest,
        sendReport: conn.sendReport,
        lastPostedAt: conn.lastPostedAt,
        lastError: conn.lastError,
        connectedAt: conn.createdAt,
        connectedBy: by ? (by.name ?? by.email) : null,
      },
    };
  }),

  connectWebhook: adminProcedure
    .input(z.object({ url: z.string().trim().max(300), locale }))
    .mutation(async ({ ctx, input }) => {
      assertFeature(ctx.member.organization.plan, "slack", ctx.locale);
      const res = await connectSlack(ctx.orgId, ctx.member.id, { url: input.url, locale: input.locale });
      if (!res.ok) failure(ctx, res);
      return { ok: true };
    }),

  update: adminProcedure
    .input(z.object({ locale: locale.optional(), sendAlerts: z.boolean().optional(), sendDigest: z.boolean().optional(), sendReport: z.boolean().optional() }))
    .mutation(async ({ ctx, input }) => {
      assertFeature(ctx.member.organization.plan, "slack", ctx.locale);
      const conn = await ctx.db.slackConnection.findUnique({ where: { organizationId: ctx.orgId } });
      if (!conn) throw new TRPCError({ code: "NOT_FOUND", message: msgIn(ctx.locale, "slackNotConnected") });
      await ctx.db.slackConnection.update({ where: { id: conn.id }, data: input });
      await audit(ctx.orgId, ctx.member.id, "slack.updated", "slackConnection", conn.id, { name: conn.channel ?? conn.teamName ?? "webhook", changed: Object.keys(input) });
      return { ok: true };
    }),

  test: adminProcedure.mutation(async ({ ctx }) => {
    assertFeature(ctx.member.organization.plan, "slack", ctx.locale);
    const res = await sendSlackTest(ctx.orgId);
    if (!res.ok) failure(ctx, res);
    return { ok: true };
  }),

  /** Stops the messages. A webhook from "Add to Slack" also stays listed in Slack until removed there. */
  disconnect: adminProcedure.mutation(async ({ ctx }) => {
    const conn = await ctx.db.slackConnection.findUnique({ where: { organizationId: ctx.orgId } });
    if (!conn) return { ok: true };
    await ctx.db.slackConnection.delete({ where: { id: conn.id } });
    await audit(ctx.orgId, ctx.member.id, "slack.disconnected", "slackConnection", conn.id, { name: conn.channel ?? conn.teamName ?? "webhook" });
    return { ok: true, configurationUrl: conn.configurationUrl };
  }),
});
