import { apiRoute } from "@/server/api/handler";
import { apiError, subscriptionOut } from "@/server/api/v1";
import { db } from "@/server/lib/db";
import { subscriptionInclude, toDTO } from "@/server/services/subscriptions";

export const GET = apiRoute<{ id: string }>("read", async (ctx, _request, { id }) => {
  const row = await db.saasSubscription.findFirst({ where: { id, organizationId: ctx.orgId }, include: subscriptionInclude });
  if (!row) return apiError(404, "not_found", "No subscription with this id in this workspace.");
  return { body: { data: subscriptionOut(toDTO(row)) } };
});
