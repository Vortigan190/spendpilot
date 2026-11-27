import { apiRoute } from "@/server/api/handler";
import { contractOut, isApiError, page, pageParams } from "@/server/api/v1";
import { termOf } from "@/server/contracts/rules";
import { db } from "@/server/lib/db";

/** Newest first, each with where it stands today: state, end of the current term, notice deadline. */
export const GET = apiRoute("read", async (ctx, request) => {
  const p = pageParams(new URL(request.url).searchParams);
  if (isApiError(p)) return p;
  const rows = await db.contract.findMany({
    where: { organizationId: ctx.orgId },
    select: {
      id: true,
      title: true,
      reference: true,
      category: true,
      amount: true,
      currency: true,
      billing: true,
      startDate: true,
      endDate: true,
      autoRenew: true,
      renewalMonths: true,
      noticeDays: true,
      cancelledAt: true,
      createdAt: true,
      supplier: { select: { id: true, name: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: p.limit + 1,
    ...(p.cursor && { cursor: { id: p.cursor }, skip: 1 }),
  });
  const now = new Date();
  const { data, nextCursor } = page(rows, p.limit);
  return {
    body: {
      data: data.map((c) => {
        const contract = { ...c, amount: c.amount === null ? null : Number(c.amount) };
        return contractOut(contract, termOf(contract, now));
      }),
      nextCursor,
    },
  };
});
