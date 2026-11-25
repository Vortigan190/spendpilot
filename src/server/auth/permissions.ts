import type { Role } from "@/types";

const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, ADMIN: 2, OWNER: 3 };

export function hasRole(role: Role, atLeast: Role): boolean {
  return RANK[role] >= RANK[atLeast];
}

export const canEdit = (role: Role) => hasRole(role, "EDITOR");
export const canManageMembers = (role: Role) => hasRole(role, "ADMIN");
export const canManageBilling = (role: Role) => role === "OWNER";

export { PLAN_LIMITS } from "@/lib/plans";
