import "server-only";
import { areaOf, entityHref, type AuditArea } from "@/lib/audit";
import type { db as appDb } from "@/server/lib/db";
import { auditWhere, entryValues, metaOf, storedName, type AuditFilters, type EntryValues } from "./entry";

type DB = typeof appDb;

export interface AuditEntry {
  id: string;
  at: Date;
  /** Who did it; null when the app did it by itself. */
  actor: string | null;
  /** Set while that person is still in the workspace. */
  actorId: string | null;
  /** Done through an API key: the actor is the key, not a person who left. */
  viaApi: boolean;
  action: string;
  area: AuditArea | null;
  entityType: string;
  entityId: string;
  /** The thing it was about, as it was called then; null when unknown. */
  name: string | null;
  /** Its page, while it still exists. */
  href: string | null;
  values: EntryValues;
}

interface Label {
  label: string;
  live: boolean;
}

/** Entity types whose current name and existence are looked up. */
const LOOKED_UP = new Set([
  "subscription",
  "supplier",
  "budget",
  "department",
  "project",
  "contract",
  "quote",
  "expense",
  "invoice",
  "member",
  "invitation",
  "expenseImport",
  "emailConnection",
]);

/** Current names, in one query per entity type, scoped to the workspace. */
async function currentLabels(db: DB, organizationId: string, rows: { entityType: string; entityId: string }[]) {
  const map = new Map<string, Label>();
  const jobs: Promise<void>[] = [];
  const job = <T>(
    type: string,
    run: (where: { id: { in: string[] }; organizationId: string }) => Promise<T[]>,
    label: (row: T) => { id: string; label: string; live?: boolean },
  ) => {
    const ids = [...new Set(rows.filter((r) => r.entityType === type).map((r) => r.entityId))];
    if (!ids.length) return;
    jobs.push(
      run({ id: { in: ids }, organizationId }).then((found) => {
        for (const x of found.map(label)) map.set(`${type}:${x.id}`, { label: x.label, live: x.live ?? true });
      }),
    );
  };
  job("subscription", (where) => db.saasSubscription.findMany({ where, select: { id: true, name: true } }), (r) => ({ id: r.id, label: r.name }));
  job("supplier", (where) => db.supplier.findMany({ where, select: { id: true, name: true } }), (r) => ({ id: r.id, label: r.name }));
  job("budget", (where) => db.budget.findMany({ where, select: { id: true, name: true } }), (r) => ({ id: r.id, label: r.name }));
  job("project", (where) => db.project.findMany({ where, select: { id: true, name: true } }), (r) => ({ id: r.id, label: r.name }));
  job("department", (where) => db.department.findMany({ where, select: { id: true, name: true } }), (r) => ({ id: r.id, label: r.name }));
  job("contract", (where) => db.contract.findMany({ where, select: { id: true, title: true } }), (r) => ({ id: r.id, label: r.title }));
  job("quote", (where) => db.quote.findMany({ where, select: { id: true, title: true } }), (r) => ({ id: r.id, label: r.title }));
  job(
    "expense",
    (where) => db.expense.findMany({ where, select: { id: true, description: true, deletedAt: true } }),
    (r) => ({ id: r.id, label: r.description, live: !r.deletedAt }),
  );
  job("invoice", (where) => db.invoice.findMany({ where, select: { id: true, fileName: true } }), (r) => ({ id: r.id, label: r.fileName }));
  job("member", (where) => db.member.findMany({ where, select: { id: true, name: true, email: true } }), (r) => ({ id: r.id, label: r.name ?? r.email }));
  job("invitation", (where) => db.invitation.findMany({ where, select: { id: true, email: true } }), (r) => ({ id: r.id, label: r.email }));
  job("expenseImport", (where) => db.expenseImport.findMany({ where, select: { id: true, fileName: true } }), (r) => ({ id: r.id, label: r.fileName }));
  job("emailConnection", (where) => db.emailConnection.findMany({ where, select: { id: true, email: true } }), (r) => ({ id: r.id, label: r.email }));
  await Promise.all(jobs);
  return map;
}

/**
 * Names for things that are gone and whose entry didn't store one ("edited the
 * invoice", then deleted): another entry about the same thing usually did.
 */
async function namesFromHistory(db: DB, organizationId: string, missing: { entityType: string; entityId: string }[]) {
  const names = new Map<string, string>();
  if (!missing.length) return names;
  const rows = await db.auditLog.findMany({
    where: { organizationId, entityId: { in: [...new Set(missing.map((m) => m.entityId))] } },
    select: { action: true, entityType: true, entityId: true, metadata: true },
    orderBy: { createdAt: "desc" },
  });
  for (const r of rows) {
    const key = `${r.entityType}:${r.entityId}`;
    const name = storedName(r.action, metaOf(r.metadata));
    if (name && !names.has(key)) names.set(key, name);
  }
  return names;
}

/** Newest first; `cursor` is the last entry of the previous page. */
export async function listEntries(
  db: DB,
  organizationId: string,
  filters: AuditFilters,
  page: { cursor?: string; take: number },
): Promise<{ entries: AuditEntry[]; nextCursor: string | null }> {
  const rows = await db.auditLog.findMany({
    where: auditWhere(organizationId, filters),
    include: { member: { select: { name: true, email: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: page.take + 1,
    ...(page.cursor && { cursor: { id: page.cursor }, skip: 1 }),
  });
  const more = rows.length > page.take;
  const shown = more ? rows.slice(0, page.take) : rows;
  const labels = await currentLabels(db, organizationId, shown);
  const unnamed = shown.filter((r) => !storedName(r.action, metaOf(r.metadata)) && !labels.has(`${r.entityType}:${r.entityId}`));
  const history = await namesFromHistory(db, organizationId, unnamed);

  const entries = shown.map((r): AuditEntry => {
    const meta = metaOf(r.metadata);
    const key = `${r.entityType}:${r.entityId}`;
    const current = labels.get(key);
    const exists = LOOKED_UP.has(r.entityType) ? !!current?.live : true;
    return {
      id: r.id,
      at: r.createdAt,
      actor: r.actorName ?? (r.member ? (r.member.name ?? r.member.email) : null),
      actorId: r.memberId,
      viaApi: meta.via === "api",
      action: r.action,
      area: areaOf(r.action),
      entityType: r.entityType,
      entityId: r.entityId,
      name: storedName(r.action, meta) ?? current?.label ?? history.get(key) ?? null,
      href: exists ? entityHref(r.action, r.entityType, r.entityId) : null,
      values: entryValues(r.action, meta),
    };
  });
  return { entries, nextCursor: more ? shown[shown.length - 1].id : null };
}
