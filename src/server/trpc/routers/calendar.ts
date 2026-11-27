import { z } from "zod";
import { isMonthKey, monthBounds } from "@/lib/calendar";
import { hasFeature } from "@/lib/plans";
import { assertFeature } from "@/server/billing/entitlements";
import { feedUrl, newFeedToken } from "@/server/calendar/feed";
import { loadCalendar } from "@/server/calendar/load";
import { env } from "@/server/lib/env";
import { audit } from "@/server/services/subscriptions";
import { protectedProcedure, router } from "../trpc";

const month = z.string().refine(isMonthKey);

/**
 * The payment calendar. The page is for everyone in the workspace, on every
 * plan; the feed for calendar apps (one private address per person) comes
 * with the plans that include it.
 */
export const calendarRouter = router({
  month: protectedProcedure.input(z.object({ month })).query(async ({ ctx, input }) => {
    const { from, to } = monthBounds(input.month);
    return { month: input.month, ...(await loadCalendar(ctx.orgId, from, to)) };
  }),

  /** Whether I have a feed. Its address is never returned again: only its hash is stored. */
  feed: protectedProcedure.query(async ({ ctx }) => {
    const feed = await ctx.db.calendarFeed.findUnique({
      where: { memberId: ctx.member.id },
      select: { createdAt: true, lastFetchedAt: true },
    });
    return { allowed: hasFeature(ctx.member.organization.plan, "calendarSync"), feed };
  }),

  /** Makes my feed address, replacing the one I had (which stops working). Returned once. */
  createFeed: protectedProcedure.mutation(async ({ ctx }) => {
    assertFeature(ctx.member.organization.plan, "calendarSync", ctx.locale);
    const { token, hash } = newFeedToken();
    const data = { organizationId: ctx.orgId, tokenHash: hash, locale: ctx.locale, createdAt: new Date(), lastFetchedAt: null };
    const feed = await ctx.db.calendarFeed.upsert({
      where: { memberId: ctx.member.id },
      create: { memberId: ctx.member.id, ...data },
      update: data,
    });
    await audit(ctx.orgId, ctx.member.id, "calendarFeed.created", "calendarFeed", feed.id);
    return { url: feedUrl(env.NEXT_PUBLIC_APP_URL, token) };
  }),

  /** Calendar apps that subscribed stop receiving updates. */
  revokeFeed: protectedProcedure.mutation(async ({ ctx }) => {
    const feed = await ctx.db.calendarFeed.findUnique({ where: { memberId: ctx.member.id }, select: { id: true } });
    if (!feed) return { ok: true };
    await ctx.db.calendarFeed.delete({ where: { id: feed.id } });
    await audit(ctx.orgId, ctx.member.id, "calendarFeed.revoked", "calendarFeed", feed.id);
    return { ok: true };
  }),
});
