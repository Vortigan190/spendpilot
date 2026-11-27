import type { Role } from "@/types";

// Who can do what (spec PRD §3, roles owner / admin / manager / member):
// - VIEWER sees everything, changes nothing.
// - EDITOR (the spec's "member") adds expenses and changes only the ones they
//   added; adds and edits subscriptions.
// - MANAGER also changes every expense, and runs suppliers and budgets.
// - ADMIN also deletes expenses, manages people and departments.
// - OWNER also handles billing.
const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2, ADMIN: 3, OWNER: 4 };

export function hasRole(role: Role, atLeast: Role): boolean {
  return RANK[role] >= RANK[atLeast];
}

export const canEdit = (role: Role) => hasRole(role, "EDITOR");
export const canManageSpend = (role: Role) => hasRole(role, "MANAGER");
export const canManageMembers = (role: Role) => hasRole(role, "ADMIN");
export const canManageBilling = (role: Role) => role === "OWNER";

/** An expense: managers and up change any; editors only the ones they added. */
export function canEditExpense(role: Role, memberId: string, createdById: string | null): boolean {
  if (canManageSpend(role)) return true;
  return canEdit(role) && !!createdById && createdById === memberId;
}

export { PLAN_LIMITS } from "@/lib/plans";
