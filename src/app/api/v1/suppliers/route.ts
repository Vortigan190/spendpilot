import { apiRoute } from "@/server/api/handler";
import { isApiError, page, pageParams, supplierOut } from "@/server/api/v1";
import { db } from "@/server/lib/db";

/** Alphabetical order isn't stable across pages; newest first is. ?archived=true for archived ones too. */
export const GET = apiRoute("read", async (ctx, request) => {
  const params = new URL(request.url).searchParams;
  const p = pageParams(params);
  if (isApiError(p)) return p;
  const rows = await db.supplier.findMany({
    where: { organizationId: ctx.orgId, ...(params.get("archived") !== "true" && { archivedAt: null }) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: p.limit + 1,
    ...(p.cursor && { cursor: { id: p.cursor }, skip: 1 }),
  });
  const { data, nextCursor } = page(rows, p.limit);
  return { body: { data: data.map(supplierOut), nextCursor } };
});
