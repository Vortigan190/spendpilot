import { alertText } from "@/server/alerts/copy";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { sendDailyAlerts } from "@/server/alerts/deliver";
import { syncAlerts } from "@/server/alerts/sync";
import { hasFeature } from "@/lib/plans";
import { assertFeature } from "@/server/billing/entitlements";
import { emailConfigured } from "@/server/lib/mailer";
import { audit } from "@/server/services/subscriptions";
import { adminProcedure, editorProcedure, protectedProcedure, router } from "../trpc";
import { serverMsg } from "@/server/lib/server-messages";

const OPEN: Prisma.AlertWhereInput = { status: { in: ["PENDING", "SENT"] }, type: { not: "WEEKLY_DIGEST" } };

export const alertRouter = router({
  list: protectedProcedure
    .input(z.object({ view: z.enum(["open", "all"]).default("open") }))
    .query(async ({ ctx, input }) => {
      const locked = !hasFeature(ctx.member.organization.plan, "renewalAlerts");
      if (!locked) await syncAlerts(ctx.orgId);
      const rows = locked ? [] : await ctx.db.alert.findMany({
        where: { organizationId: ctx.orgId, ...(input.view === "open" ? OPEN : {}) },
        include: { subscription: { select: { name: true, logoUrl: true, nextRenewalDate: true } } },
        orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
        take: 200,
      });
      const dismissers = await ctx.db.member.findMany({
        where: { id: { in: rows.map((r) => r.dismissedBy).filter((x): x is string => !!x && x !== "system") } },
        select: { id: true, name: true },
      });
      const nameOf = new Map(dismissers.map((m) => [m.id, m.name]));
      return {
        locked,
        emailConfigured: emailConfigured(),
        alerts: rows.map((a) => ({
          id: a.id,
          type: a.type,
          severity: a.severity,
          status: a.status,
          ...alertText(ctx.locale, a),
          createdAt: a.createdAt,
          sentAt: a.sentAt,
          dismissedAt: a.dismissedAt,
          dismissedBy: a.dismissedBy === "system" ? "system" : a.dismissedBy ? (nameOf.get(a.dismissedBy) ?? "someone") : null,
          subscription: a.subscriptionId && a.subscription ? { id: a.subscriptionId, ...a.subscription } : null,
        })),
      };
    }),

  openCount: protectedProcedure.query(({ ctx }) =>
    ctx.db.alert.count({ where: { organizationId: ctx.orgId, ...OPEN } }),
  ),

  dismiss: editorProcedure.input(z.object({ id: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    const res = await ctx.db.alert.updateMany({
      where: { id: input.id, organizationId: ctx.orgId, ...OPEN },
      data: { status: "DISMISSED", dismissedAt: new Date(), dismissedBy: ctx.member.id },
    });
    if (!res.count) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("alertNotFound") });
    await audit(ctx.orgId, ctx.member.id, "alert.dismissed", "alert", input.id);
    return { ok: true };
  }),

  /** What the daily cron does, on demand: refresh alerts and email whoever has pending ones. */
  sendNow: adminProcedure.mutation(async ({ ctx }) => {
    assertFeature(ctx.member.organization.plan, "renewalAlerts", ctx.locale);
    await syncAlerts(ctx.orgId, { force: true });
    const res = await sendDailyAlerts(ctx.orgId);
    return { ...res, configured: emailConfigured() };
  }),
});
