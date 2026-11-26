import "server-only";
import { TRPCError } from "@trpc/server";
import type { Locale } from "@/i18n/config";
import { PLAN_LIMITS } from "@/lib/plans";
import type { Plan } from "@/types";
import { db } from "@/server/lib/db";
import { msgIn } from "@/server/lib/server-messages";
import { canAddSupplier, findByName } from "./rules";

/** Active suppliers, the ones the plan counts. */
export const activeSuppliers = (organizationId: string) =>
  db.supplier.count({ where: { organizationId, archivedAt: null } });

export function assertSupplierRoom(active: number, plan: Plan, locale: Locale) {
  const limit = PLAN_LIMITS[plan].suppliers;
  if (!canAddSupplier(active, limit)) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(locale, "supplierLimit", { limit }) });
  }
}

/**
 * The supplier a name typed on an expense means: an existing one (same name,
 * ignoring case and "S.r.l."/"SpA"), or a new one created on the spot.
 */
export async function resolveSupplier(
  ctx: { orgId: string; locale: Locale; plan: Plan },
  typed: string | null,
): Promise<string | null> {
  const name = typed?.replace(/\s+/g, " ").trim();
  if (!name) return null;
  const suppliers = await db.supplier.findMany({
    where: { organizationId: ctx.orgId },
    select: { id: true, name: true },
  });
  const known = findByName(suppliers, name);
  if (known) return known.id;

  assertSupplierRoom(await activeSuppliers(ctx.orgId), ctx.plan, ctx.locale);
  try {
    const created = await db.supplier.create({ data: { organizationId: ctx.orgId, name }, select: { id: true } });
    return created.id;
  } catch (err) {
    // Someone saved the same new name a moment ago: use theirs.
    const again = await db.supplier.findFirst({ where: { organizationId: ctx.orgId, name }, select: { id: true } });
    if (again) return again.id;
    throw err;
  }
}
