import { z } from "zod";
import { assertFeature } from "@/server/billing/entitlements";
import { loadForecast } from "@/server/forecast/load";
import { HORIZONS, type Horizon } from "@/server/forecast/rules";
import { protectedProcedure, router } from "../trpc";

const horizon = z
  .number()
  .int()
  .refine((n): n is Horizon => (HORIZONS as readonly number[]).includes(n))
  .default(6);

/** Read-only, for everyone in the workspace, on the plans that include it. */
export const forecastRouter = router({
  get: protectedProcedure.input(z.object({ horizon })).query(({ ctx, input }) => {
    assertFeature(ctx.member.organization.plan, "forecast", ctx.locale);
    return loadForecast(ctx.orgId, input.horizon as Horizon);
  }),
});
