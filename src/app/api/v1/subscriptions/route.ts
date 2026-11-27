import type { Prisma } from "@/generated/prisma/client";
import { apiRoute } from "@/server/api/handler";
import { enumParam, isApiError, page, pageParams, subscriptionOut } from "@/server/api/v1";
import { db } from "@/server/lib/db";
import { subscriptionInclude, toDTO } from "@/server/services/subscriptions";

const STATUSES = ["ACTIVE", "TRIAL", "PAUSED", "CANCELLED", "PENDING_REVIEW"] as const;

/** Newest first. ?status=ACTIVE, ?archived=true for archived ones too. */
export const GET = apiRoute("read", async (ctx, request) => {
  const params = new URL(request.url).searchParams;
  const p = pageParams(params);
  if (isApiError(p)) return p;
  const status = enumParam(params, "status", STATUSES);
  if (isApiError(status)) return status;
  const where: Prisma.SaasSubscriptionWhereInput = {
    organizationId: ctx.orgId,
    ...(params.get("archived") !== "true" && { archivedAt: null }),
    ...(status && { status }),
  };
  const rows = await db.saasSubscription.findMany({
    where,
    include: subscriptionInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: p.limit + 1,
    ...(p.cursor && { cursor: { id: p.cursor }, skip: 1 }),
  });
  const { data, nextCursor } = page(rows, p.limit);
  return { body: { data: data.map((r) => subscriptionOut(toDTO(r))), nextCursor } };
});
