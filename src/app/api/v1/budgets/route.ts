import { apiRoute } from "@/server/api/handler";
import { budgetOut } from "@/server/api/v1";
import { budgetStatuses } from "@/server/budgets/status";

/** Every budget with where it stands in its current period, as on the budgets page. */
export const GET = apiRoute("read", async (ctx) => {
  const rows = await budgetStatuses(ctx.orgId);
  return { body: { data: rows.map((r) => budgetOut(r.budget, r.progress)), nextCursor: null } };
});
