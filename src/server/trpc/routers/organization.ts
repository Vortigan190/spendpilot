import { z } from "zod";
import { hasFeature } from "@/lib/plans";
import { computeHealth } from "@/server/services/health-scorer";
import { audit, listOrgSubscriptions } from "@/server/services/subscriptions";
import { CURRENCIES, inCurrency } from "@/lib/fx";
import { getRates } from "@/server/fx/rates";
import { idleSeatsTotal } from "@/server/services/seats";
import { cancelledSavings, categoryBreakdown, isCountedAt, monthlyTotal, monthOverMonth, round2, spendSeries, toMonthly, upcomingRenewals } from "@/server/services/spend";
import { adminProcedure, editorProcedure, protectedProcedure, router } from "../trpc";

export const organizationRouter = router({
  current: protectedProcedure.query(({ ctx }) => ({
    id: ctx.member.organization.id,
    name: ctx.member.organization.name,
    plan: ctx.member.organization.plan,
    me: { id: ctx.member.id, name: ctx.member.name, email: ctx.member.email, role: ctx.member.role },
    onboarded: !!ctx.member.organization.onboardedAt,
    currency: ctx.member.organization.currency,
  })),

  /** The currency totals are shown in. Rows keep the currency they were entered in. */
  setCurrency: adminProcedure.input(z.object({ currency: z.enum(CURRENCIES) })).mutation(async ({ ctx, input }) => {
    const from = ctx.member.organization.currency;
    if (from === input.currency) return { currency: from };
    await ctx.db.organization.update({ where: { id: ctx.orgId }, data: { currency: input.currency } });
    await audit(ctx.orgId, ctx.member.id, "organization.currency_changed", "organization", ctx.orgId, { from, to: input.currency });
    return { currency: input.currency };
  }),

  /** Last onboarding step (or "skip setup"): the dashboard stops offering it. */
  completeOnboarding: adminProcedure.mutation(async ({ ctx }) => {
    await ctx.db.organization.updateMany({
      where: { id: ctx.orgId, onboardedAt: null },
      data: { onboardedAt: new Date() },
    });
    return { ok: true };
  }),

  /** Everything the dashboard shows, computed in one pass. */
  overview: protectedProcedure.query(async ({ ctx }) => {
    const all = await listOrgSubscriptions(ctx.orgId);
    const now = new Date();
    // Totals in the workspace's currency: other currencies converted at the ECB rate, or left out and counted.
    const currency = ctx.member.organization.currency;
    const { rows, note: fx } = inCurrency(all, currency, await getRates());
    const subs = rows.map((s) => ({ ...s, monthlyCost: toMonthly(s.amount, s.billingCycle) }));
    const series = spendSeries(subs, 6, now);
    const monthly = monthlyTotal(subs, now);
    const health = computeHealth(all, now);
    return {
      monthly,
      currency,
      fx,
      // What the last twelve months of cancellations no longer cost.
      savings: cancelledSavings(subs, currency, 365, now),
      // What seats nobody uses cost a year, on tools still running.
      idleSeats: idleSeatsTotal(subs.filter((s) => isCountedAt(s, now)), currency),
      annual: round2(monthly * 12),
      mom: monthOverMonth(series),
      series,
      activeCount: all.filter((s) => ["ACTIVE", "TRIAL", "PAST_DUE"].includes(s.status)).length,
      pendingCount: all.filter((s) => s.status === "PENDING_REVIEW").length,
      renewals7: upcomingRenewals(all, 7, now).length,
      // Each renewal as it will be charged, in its own currency.
      upcoming: upcomingRenewals(all, 30, now).slice(0, 6),
      categories: categoryBreakdown(subs, now),
      // null = not on this plan; the dashboard shows an upgrade card instead.
      health: hasFeature(ctx.member.organization.plan, "healthScore")
        ? { score: health.score, grade: health.grade, tone: health.tone, issues: health.issues.length }
        : null,
    };
  }),

  /** null when the plan doesn't include the health score. */
  health: protectedProcedure.query(async ({ ctx }) => {
    if (!hasFeature(ctx.member.organization.plan, "healthScore")) return null;
    const subs = await listOrgSubscriptions(ctx.orgId);
    const report = computeHealth(subs);
    const byId = Object.fromEntries(subs.map((s) => [s.id, s]));
    return {
      ...report,
      issues: report.issues.map((i) => ({
        ...i,
        subscriptions: i.subscriptionIds.map((id) => byId[id]).filter(Boolean),
      })),
    };
  }),

  categories: protectedProcedure.query(({ ctx }) =>
    ctx.db.category.findMany({
      where: { organizationId: ctx.orgId },
      select: { id: true, name: true, color: true, icon: true },
      orderBy: { sortOrder: "asc" },
    }),
  ),

  members: protectedProcedure.query(({ ctx }) =>
    ctx.db.member.findMany({
      where: { organizationId: ctx.orgId },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true },
      orderBy: { createdAt: "asc" },
    }),
  ),

  createCategory: editorProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(40),
        color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#3046b4"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const count = await ctx.db.category.count({ where: { organizationId: ctx.orgId } });
      return ctx.db.category.create({
        data: { ...input, organizationId: ctx.orgId, sortOrder: count },
        select: { id: true, name: true, color: true, icon: true },
      });
    }),
});
