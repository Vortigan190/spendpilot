import "server-only";
import { NextResponse } from "next/server";
import { hasFeature } from "@/lib/plans";
import type { Plan } from "@/types";
import { db } from "@/server/lib/db";
import { allows, apiError, bearerKey, hashKey, isApiError, nextWindow, RATE_LIMIT, type ApiError, type ApiScope } from "./v1";

export interface ApiContext {
  orgId: string;
  orgName: string;
  plan: Plan;
  key: { id: string; name: string; prefix: string; scope: string };
  remaining: number;
}

const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export function errorResponse(e: ApiError, headers: Record<string, string> = {}) {
  return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status, headers: { ...HEADERS, ...headers } });
}

/** Counts this request in the key's window; retried when another request got there first. */
async function countRequest(key: { id: string; windowStart: Date | null; windowCount: number }) {
  let state = key;
  for (let attempt = 0; attempt < 3; attempt++) {
    const now = new Date();
    const next = nextWindow(state, now);
    if (!next.allowed) return next;
    const done = await db.apiKey.updateMany({
      where: { id: key.id, windowStart: state.windowStart, windowCount: state.windowCount },
      data: { windowStart: next.windowStart, windowCount: next.windowCount, lastUsedAt: now },
    });
    if (done.count === 1) return next;
    const fresh = await db.apiKey.findUnique({ where: { id: key.id }, select: { windowStart: true, windowCount: true } });
    if (!fresh) break;
    state = { ...key, ...fresh };
  }
  return { allowed: false, remaining: 0, retryAfter: 1 } as const;
}

type Handler<P> = (ctx: ApiContext, request: Request, params: P) => Promise<{ status?: number; body: unknown } | ApiError>;

/**
 * Wraps a /api/v1 route: the key (Bearer, never a session cookie), the plan,
 * the scope and the rate limit, then JSON out. Errors are
 * { "error": { "code", "message" } }.
 */
export function apiRoute<P = Record<string, never>>(scope: ApiScope, handler: Handler<P>) {
  return async (request: Request, route: { params: Promise<P> }) => {
    const token = bearerKey(request.headers.get("authorization"));
    if (!token) return errorResponse(apiError(401, "unauthorized", "Send an API key as: Authorization: Bearer sp_…"), { "WWW-Authenticate": "Bearer" });
    const key = await db.apiKey.findUnique({
      where: { hash: hashKey(token) },
      include: { organization: { select: { id: true, name: true, plan: true } } },
    });
    if (!key || key.revokedAt) return errorResponse(apiError(401, "unauthorized", "This API key doesn't exist or was revoked."), { "WWW-Authenticate": "Bearer" });
    if (!hasFeature(key.organization.plan, "api")) return errorResponse(apiError(403, "plan", "API access is on the Pro plan."));
    if (!allows(key.scope, scope)) return errorResponse(apiError(403, "scope", "This key can only read. Create a write key to add expenses."));

    const window = await countRequest(key);
    const limits = { "X-RateLimit-Limit": String(RATE_LIMIT), "X-RateLimit-Remaining": String(window.remaining) };
    if (!window.allowed) {
      return errorResponse(apiError(429, "rate_limited", `Too many requests: at most ${RATE_LIMIT} a minute per key.`), {
        ...limits,
        "Retry-After": String(window.retryAfter),
      });
    }

    try {
      const ctx: ApiContext = {
        orgId: key.organization.id,
        orgName: key.organization.name,
        plan: key.organization.plan,
        key: { id: key.id, name: key.name, prefix: key.prefix, scope: key.scope },
        remaining: window.remaining,
      };
      const out = await handler(ctx, request, await route.params);
      if (isApiError(out)) return errorResponse(out, limits);
      return NextResponse.json(out.body, { status: out.status ?? 200, headers: { ...HEADERS, ...limits } });
    } catch (err) {
      console.error("API v1 error:", err instanceof Error ? err.message : err);
      return errorResponse(apiError(500, "internal", "Something went wrong on our side."), limits);
    }
  };
}
