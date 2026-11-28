import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertFeature } from "@/server/billing/entitlements";
import { claudeConfigured, demoMode, env, googleOAuthConfigured, microsoftOAuthConfigured } from "@/server/lib/env";
import { encryptToken } from "@/server/lib/token-crypto";
import { DEMO_INBOX_EMAIL, isDemoConnection, runScan } from "@/server/scanner/scan";
import { audit, listOrgSubscriptions } from "@/server/services/subscriptions";
import { editorProcedure, protectedProcedure, router } from "../trpc";
import { serverMsg } from "@/server/lib/server-messages";

export const scannerRouter = router({
  status: protectedProcedure.query(async ({ ctx }) => {
    const [connections, subs] = await Promise.all([
      ctx.db.emailConnection.findMany({
        where: { organizationId: ctx.orgId },
        select: {
          id: true,
          provider: true,
          email: true,
          lastScanAt: true,
          scanStatus: true,
          subscriptionsFound: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      listOrgSubscriptions(ctx.orgId),
    ]);
    return {
      plan: ctx.member.organization.plan,
      googleConfigured: googleOAuthConfigured(),
      microsoftConfigured: microsoftOAuthConfigured(),
      sampleInbox: demoMode(),
      detector: claudeConfigured() ? { kind: "claude" as const, model: env.SCANNER_MODEL } : { kind: "rules" as const },
      connections: connections.map((c) => ({ ...c, demo: isDemoConnection(c) })),
      pending: subs.filter((s) => s.status === "PENDING_REVIEW"),
    };
  }),

  /** DEMO sign-in stand-in for OAuth: a sample inbox owned by the org. Never with real accounts. */
  connectDemo: editorProcedure.mutation(async ({ ctx }) => {
    if (!demoMode()) throw new TRPCError({ code: "FORBIDDEN", message: await serverMsg("realInbox") });
    assertFeature(ctx.member.organization.plan, "emailScanner", ctx.locale);
    const conn = await ctx.db.emailConnection.upsert({
      where: { organizationId_email: { organizationId: ctx.orgId, email: DEMO_INBOX_EMAIL } },
      create: {
        organizationId: ctx.orgId,
        memberId: ctx.member.id,
        provider: "OTHER",
        email: DEMO_INBOX_EMAIL,
        accessToken: encryptToken("demo"),
      },
      update: {},
    });
    await audit(ctx.orgId, ctx.member.id, "scanner.connected", "emailConnection", conn.id, { provider: "demo" });
    return { id: conn.id };
  }),

  scan: editorProcedure.input(z.object({ connectionId: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    assertFeature(ctx.member.organization.plan, "emailScanner", ctx.locale);
    try {
      return await runScan(input.connectionId, ctx.orgId, ctx.member.id);
    } catch (err) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: err instanceof Error ? `Scan failed: ${err.message}` : "Scan failed",
        cause: err,
      });
    }
  }),

  disconnect: editorProcedure.input(z.object({ connectionId: z.string().cuid() })).mutation(async ({ ctx, input }) => {
    // Deleting the row deletes the encrypted tokens with it.
    const res = await ctx.db.emailConnection.deleteMany({
      where: { id: input.connectionId, organizationId: ctx.orgId },
    });
    if (!res.count) throw new TRPCError({ code: "NOT_FOUND", message: await serverMsg("connectionNotFound") });
    await audit(ctx.orgId, ctx.member.id, "scanner.disconnected", "emailConnection", input.connectionId);
    return { ok: true };
  }),
});
