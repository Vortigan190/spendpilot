// Team rules (spec §1.2 "Team Ownership", step 10). Pure, so every
// permission edge case is a unit test, not a manual check.
import { z } from "zod";
import { PLAN_LIMITS, planName } from "@/lib/plans";
import type { Plan, Role } from "@/types";

type Who = { id: string; role: Role };
export type Verdict = { ok: true } | { ok: false; reason: string };

const OK: Verdict = { ok: true };
const no = (reason: string): Verdict => ({ ok: false, reason });
const isAdmin = (r: Role) => r === "OWNER" || r === "ADMIN";

/**
 * - Only owners and admins manage people; nobody changes their own role.
 * - The owner's role changes only through a transfer the owner makes.
 * - Making someone OWNER is a transfer: only the owner can do it.
 */
export function canChangeRole(actor: Who, target: Who, to: Role): Verdict {
  if (!isAdmin(actor.role)) return no("Only owners and admins can change roles.");
  if (actor.id === target.id) return no("You can't change your own role.");
  if (target.role === to) return no("They already have that role.");
  if (target.role === "OWNER") return no("The owner's role changes only when they transfer ownership.");
  if (to === "OWNER" && actor.role !== "OWNER") return no("Only the owner can transfer ownership.");
  return OK;
}

export function canRemove(actor: Who, target: Who): Verdict {
  if (!isAdmin(actor.role)) return no("Only owners and admins can remove people.");
  if (actor.id === target.id) return no("You can't remove yourself.");
  if (target.role === "OWNER") return no("The owner can't be removed. Transfer ownership first.");
  if (target.role === "ADMIN" && actor.role !== "OWNER") return no("Only the owner can remove an admin.");
  return OK;
}

/**
 * When the owner deletes their account, ownership passes to the longest-standing
 * admin, else manager, else editor, else viewer. null = nobody left: the workspace goes too.
 */
export function pickNewOwner<M extends { id: string; role: Role; createdAt: Date }>(remaining: M[]): M | null {
  for (const role of ["ADMIN", "MANAGER", "EDITOR", "VIEWER"] as const) {
    const candidates = remaining.filter((m) => m.role === role).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    if (candidates[0]) return candidates[0];
  }
  return null;
}

/** Roles an admin may hand out in an invite (ownership is never invited). */
export const INVITABLE_ROLES = ["ADMIN", "MANAGER", "EDITOR", "VIEWER"] as const satisfies readonly Role[];

export function canInviteAs(actor: Who, role: Role): Verdict {
  if (!isAdmin(actor.role)) return no("Only owners and admins can invite people.");
  if (role === "OWNER") return no("Invite them first, then transfer ownership.");
  if (role === "ADMIN" && actor.role !== "OWNER") return no("Only the owner can invite admins.");
  return OK;
}

/** Seats = members + invites still pending. Flat price, but plans cap headcount (spec §1.3). */
export function seatCheck(plan: Plan, used: number, adding: number): Verdict {
  const limit = PLAN_LIMITS[plan].users;
  if (used + adding <= limit) return OK;
  const left = Math.max(0, limit - used);
  return no(
    limit === 1
      ? `The ${planName(plan)} plan is for one person. Upgrade to Starter to invite up to ${PLAN_LIMITS.STARTER.users}.`
      : `The ${planName(plan)} plan includes ${limit} people; ${left === 0 ? "no seats are" : `only ${left} seat${left === 1 ? " is" : "s are"}`} left.`,
  );
}

const emailSchema = z.email();

/** "a@x.com, b@y.com; c@z.com\n…" → unique lowercase valid emails + the rest. */
export function parseInviteEmails(input: string): { valid: string[]; invalid: string[] } {
  const parts = input
    .split(/[\s,;]+/)
    .map((p) => p.trim().replace(/^<|>$/g, "").toLowerCase())
    .filter(Boolean);
  const valid = new Set<string>();
  const invalid: string[] = [];
  for (const p of parts) {
    if (emailSchema.safeParse(p).success) valid.add(p);
    else invalid.push(p);
  }
  return { valid: [...valid], invalid };
}

export const INVITE_TTL_DAYS = 7;
