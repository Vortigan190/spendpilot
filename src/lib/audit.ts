// The activity log's areas and links. Shared by the server (filters) and the
// page (labels, links), so both agree on what belongs where.

export const AUDIT_AREAS = [
  "expenses",
  "suppliers",
  "budgets",
  "departments",
  "projects",
  "contracts",
  "quotes",
  "requests",
  "invoices",
  "subscriptions",
  "team",
  "scanner",
  "integrations",
  "account",
] as const;
export type AuditArea = (typeof AUDIT_AREAS)[number];

/** Rows in one CSV export: a year of a busy team. Past it, narrow the dates. */
export const EXPORT_MAX = 5000;

/** The first part of an action ("expense" in "expense.created"), per area. */
const PREFIXES: Record<AuditArea, readonly string[]> = {
  expenses: ["expense"],
  suppliers: ["supplier"],
  budgets: ["budget"],
  departments: ["department"],
  projects: ["project"],
  contracts: ["contract"],
  quotes: ["quote"],
  requests: ["request"],
  invoices: ["invoice"],
  subscriptions: ["subscription"],
  team: ["member"],
  scanner: ["scanner", "statement"],
  integrations: ["slack", "apiKey", "calendarFeed"],
  account: ["organization", "billing", "alert"],
};

/** What an area's actions start with, for a startsWith filter. */
export const areaPrefixes = (area: AuditArea) => PREFIXES[area].map((p) => `${p}.`);

export function areaOf(action: string): AuditArea | null {
  const prefix = action.split(".")[0];
  return AUDIT_AREAS.find((a) => PREFIXES[a].includes(prefix)) ?? null;
}

/** Message keys can't contain dots: "expense.import_undone" → "expense_import_undone". */
export const actionKey = (action: string) => action.replaceAll(".", "_");

/** Where the thing an entry is about lives, or null when no page shows it. */
export function entityHref(action: string, entityType: string, entityId: string): string | null {
  if (action.startsWith("statement.")) return "/scanner";
  switch (entityType) {
    case "subscription":
      return `/subscriptions/${entityId}`;
    case "member":
      return `/team/${entityId}`;
    case "invitation":
      return "/team";
    case "expense":
      return "/expenses";
    case "expenseImport":
      return "/expenses/import";
    case "supplier":
      return "/suppliers";
    case "budget":
      return "/budgets";
    case "department":
      return "/settings/departments";
    case "project":
      return "/settings/projects";
    case "contract":
      return "/contracts";
    case "quote":
      return "/contracts?tab=quotes";
    case "invoice":
      return "/invoices";
    case "emailConnection":
      return "/scanner";
    case "slackConnection":
    case "apiKey":
      return "/settings/integrations";
    case "calendarFeed":
      return "/calendar";
    case "purchaseRequest":
      return "/requests";
    case "organization":
      return action.startsWith("billing.") ? "/settings/billing" : null;
    default:
      return null;
  }
}

/**
 * A CSV file as text. Cells that start like a formula get a leading
 * apostrophe, so a supplier called "=HYPERLINK(...)" stays text in Excel.
 */
export function toCsv(rows: readonly (readonly (string | number | null)[])[], delimiter = ","): string {
  const cell = (value: string | number | null) => {
    let s = value === null ? "" : String(value);
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /["\n\r]/.test(s) || s.includes(delimiter) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(delimiter)).join("\r\n");
}
