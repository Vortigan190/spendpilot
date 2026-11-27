import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertFeature } from "@/server/billing/entitlements";
import { availablePeriods, getReport, listReports } from "@/server/reports/load";
import { isPeriod } from "@/server/reports/monthly";
import { managerProcedure, protectedProcedure, router } from "../trpc";

/**
 * Monthly reports (Pro). Everyone in the workspace can read them; managers
 * and up can rebuild one from today's data (an expense entered late, say).
 * The PDF itself comes from /api/reports/[period].
 */
export const reportRouter = router({
  list: protectedProcedure.query(({ ctx }) => {
    assertFeature(ctx.member.organization.plan, "reports", ctx.locale);
    return listReports(ctx.orgId);
  }),

  refresh: managerProcedure.input(z.object({ period: z.string().refine(isPeriod) })).mutation(async ({ ctx, input }) => {
    assertFeature(ctx.member.organization.plan, "reports", ctx.locale);
    if (!(await availablePeriods(ctx.orgId)).includes(input.period)) throw new TRPCError({ code: "NOT_FOUND" });
    const { report } = await getReport(ctx.orgId, input.period, { refresh: true });
    return { period: report.period, total: report.total, currency: report.currency, generatedAt: report.generatedAt };
  }),
});
