import { describe, expect, it } from "vitest";
import { canEdit, canEditExpense, canManageMembers, canManageSpend, hasRole } from "@/server/auth/permissions";
import { INVITABLE_ROLES, canChangeRole, canInviteAs, pickNewOwner } from "@/server/team/rules";

describe("roles in order", () => {
  it("puts the manager between editor and admin", () => {
    expect(hasRole("MANAGER", "EDITOR")).toBe(true);
    expect(hasRole("MANAGER", "ADMIN")).toBe(false);
    expect(hasRole("ADMIN", "MANAGER")).toBe(true);
  });

  it("lets managers run the spending but not people", () => {
    expect(canManageSpend("MANAGER")).toBe(true);
    expect(canManageSpend("EDITOR")).toBe(false);
    expect(canManageMembers("MANAGER")).toBe(false);
    expect(canEdit("MANAGER")).toBe(true);
    expect(canEdit("VIEWER")).toBe(false);
  });
});

describe("canEditExpense", () => {
  it("lets editors change only the expenses they added", () => {
    expect(canEditExpense("EDITOR", "m1", "m1")).toBe(true);
    expect(canEditExpense("EDITOR", "m1", "m2")).toBe(false);
    // Imported or seeded rows with no author belong to nobody: managers only.
    expect(canEditExpense("EDITOR", "m1", null)).toBe(false);
  });

  it("lets managers, admins and the owner change any", () => {
    for (const role of ["MANAGER", "ADMIN", "OWNER"] as const) expect(canEditExpense(role, "m1", "m2")).toBe(true);
  });

  it("never lets viewers change one, not even their own", () => {
    expect(canEditExpense("VIEWER", "m1", "m1")).toBe(false);
  });
});

describe("the manager on the team", () => {
  const owner = { id: "o", role: "OWNER" as const };
  const admin = { id: "a", role: "ADMIN" as const };
  const manager = { id: "m", role: "MANAGER" as const };
  const editor = { id: "e", role: "EDITOR" as const };

  it("can be invited by admins, and doesn't manage people", () => {
    expect(INVITABLE_ROLES).toContain("MANAGER");
    expect(canInviteAs(admin, "MANAGER").ok).toBe(true);
    expect(canInviteAs(manager, "EDITOR").ok).toBe(false);
    expect(canChangeRole(admin, editor, "MANAGER").ok).toBe(true);
    expect(canChangeRole(manager, editor, "VIEWER").ok).toBe(false);
  });

  it("is next in line for ownership after the admins", () => {
    const at = (d: string) => new Date(d);
    const remaining = [
      { ...editor, createdAt: at("2025-01-01") },
      { ...manager, createdAt: at("2026-01-01") },
    ];
    expect(pickNewOwner(remaining)?.id).toBe("m");
    expect(pickNewOwner([...remaining, { ...admin, createdAt: at("2026-06-01") }])?.id).toBe("a");
    expect(owner.role).toBe("OWNER");
  });
});
