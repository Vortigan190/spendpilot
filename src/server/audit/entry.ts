// Pure parts of the activity log: filters and what an entry says. No database,
// so they are tested on their own.
import type { Prisma } from "@/generated/prisma/client";
import { areaPrefixes, type AuditArea } from "@/lib/audit";

export interface AuditFilters {
  /** A member id, or "system" for what the app did by itself. */
  actor?: string;
  area?: AuditArea;
  from?: Date;
  to?: Date;
  /** One record's history (the detail panel of an expense, invoice or request). */
  entity?: { type: string; id: string };
}

/** The figures a sentence needs, picked out of the stored details. */
export interface EntryValues {
  amount?: number;
  currency?: string;
  from?: string;
  to?: string;
  count?: number;
  role?: string;
}

export function auditWhere(organizationId: string, f: AuditFilters): Prisma.AuditLogWhereInput {
  return {
    organizationId,
    // "system": nobody acted. A person who has since left keeps their name.
    ...(f.actor === "system" ? { memberId: null, actorName: null } : f.actor ? { memberId: f.actor } : {}),
    ...(f.area && { OR: areaPrefixes(f.area).map((p) => ({ action: { startsWith: p } })) }),
    ...(f.entity && { entityType: f.entity.type, entityId: f.entity.id }),
    ...((f.from || f.to) && { createdAt: { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) } }),
  };
}

const text = (v: unknown) => (typeof v === "string" && v ? v : typeof v === "number" ? String(v) : undefined);
const num = (v: unknown) => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
};

/** Stored details as they come back from the database: any JSON. */
export function metaOf(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

export function entryValues(action: string, meta: Record<string, unknown>): EntryValues {
  switch (action) {
    case "expense.created":
    case "request.created":
      return { amount: num(meta.amount), currency: text(meta.currency) };
    case "expense.imported":
    case "scanner.completed":
    case "statement.imported":
      return { count: num(meta.imported) };
    case "expense.import_undone":
      return { count: num(meta.removed) };
    case "quote.approved":
      return { count: num(meta.othersRejected) ?? 0 };
    case "subscription.price_changed":
      return { from: text(meta.from), to: text(meta.to), currency: text(meta.currency) };
    case "subscription.renewed":
      return { to: text(meta.to) };
    case "department.renamed":
    case "member.role_changed":
    case "billing.plan_changed":
    case "organization.currency_changed":
      return { from: text(meta.from), to: text(meta.to) };
    case "member.handover":
      return { count: num(meta.count), to: text(meta.to) };
    case "member.invited":
    case "member.joined":
      return { role: text(meta.role) };
    default:
      return {};
  }
}

/** The name stored with the entry: what the thing was called at the time. */
export function storedName(action: string, meta: Record<string, unknown>): string | undefined {
  if (action === "department.renamed") return text(meta.to);
  return text(meta.name) ?? text(meta.title) ?? text(meta.description) ?? text(meta.fileName) ?? text(meta.email);
}
