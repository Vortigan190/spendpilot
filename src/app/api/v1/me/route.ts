import { apiRoute } from "@/server/api/handler";
import { RATE_LIMIT } from "@/server/api/v1";

/** Which workspace a key belongs to and what it may do: the call to check a key works. */
export const GET = apiRoute("read", async (ctx) => ({
  body: {
    data: {
      workspace: { id: ctx.orgId, name: ctx.orgName, plan: ctx.plan },
      key: { name: ctx.key.name, prefix: ctx.key.prefix, scope: ctx.key.scope },
      rateLimit: { perMinute: RATE_LIMIT, remaining: ctx.remaining },
    },
  },
}));
