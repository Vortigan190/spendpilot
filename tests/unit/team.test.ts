import { describe, expect, it } from "vitest";
import { canChangeRole, canInviteAs, canRemove, parseInviteEmails, seatCheck } from "@/server/team/rules";
import { hashInviteToken, newInviteToken } from "@/server/team/tokens";

const owner = { id: "o", role: "OWNER" as const };
const admin = { id: "a", role: "ADMIN" as const };
const admin2 = { id: "a2", role: "ADMIN" as const };
const editor = { id: "e", role: "EDITOR" as const };
const viewer = { id: "v", role: "VIEWER" as const };

describe("canChangeRole", () => {
  it("lets admins promote and demote non-owners", () => {
    expect(canChangeRole(admin, viewer, "EDITOR").ok).toBe(true);
    expect(canChangeRole(admin, editor, "ADMIN").ok).toBe(true);
    expect(canChangeRole(admin, admin2, "VIEWER").ok).toBe(true);
  });

  it("refuses editors and viewers", () => {
    expect(canChangeRole(editor, viewer, "EDITOR").ok).toBe(false);
  });

  it("never lets anyone change their own role", () => {
    expect(canChangeRole(admin, admin, "VIEWER")).toEqual({ ok: false, reason: "You can't change your own role." });
  });

  it("protects the owner and keeps transfers with the owner", () => {
    expect(canChangeRole(admin, owner, "ADMIN").ok).toBe(false);
    expect(canChangeRole(admin, editor, "OWNER").ok).toBe(false);
    expect(canChangeRole(owner, editor, "OWNER").ok).toBe(true);
  });

  it("rejects no-op changes", () => {
    expect(canChangeRole(owner, editor, "EDITOR").ok).toBe(false);
  });
});

describe("canRemove", () => {
  it("lets admins remove editors and viewers", () => {
    expect(canRemove(admin, viewer).ok).toBe(true);
  });
  it("keeps the owner, yourself, and (for admins) other admins", () => {
    expect(canRemove(admin, owner).ok).toBe(false);
    expect(canRemove(admin, admin).ok).toBe(false);
    expect(canRemove(admin, admin2).ok).toBe(false);
    expect(canRemove(owner, admin).ok).toBe(true);
  });
});

describe("canInviteAs", () => {
  it("never invites owners and keeps admin invites with the owner", () => {
    expect(canInviteAs(owner, "OWNER").ok).toBe(false);
    expect(canInviteAs(admin, "ADMIN").ok).toBe(false);
    expect(canInviteAs(owner, "ADMIN").ok).toBe(true);
    expect(canInviteAs(admin, "VIEWER").ok).toBe(true);
    expect(canInviteAs(editor, "VIEWER").ok).toBe(false);
  });
});

describe("seatCheck", () => {
  it("counts members plus pending invites against the plan", () => {
    expect(seatCheck("STARTER", 28, 2).ok).toBe(true);
    expect(seatCheck("STARTER", 29, 2)).toEqual({ ok: false, reason: "The Starter plan includes 30 people; only 1 seat is left." });
    expect(seatCheck("SOLO", 1, 1)).toEqual({ ok: false, reason: "The Solo plan is for one person. Upgrade to Starter to invite up to 30." });
    expect(seatCheck("ULTRA", 400, 25)).toEqual({ ok: true });
    expect(seatCheck("PRO", 149, 1).ok).toBe(true);
    expect(seatCheck("PRO", 150, 1).ok).toBe(false);
  });
});

describe("parseInviteEmails", () => {
  it("splits on commas, semicolons and whitespace, lowercases and dedupes", () => {
    expect(parseInviteEmails("Ana@Acme.test, bo@acme.test;\n<cy@acme.test> ana@acme.test")).toEqual({
      valid: ["ana@acme.test", "bo@acme.test", "cy@acme.test"],
      invalid: [],
    });
  });
  it("reports what isn't an email", () => {
    expect(parseInviteEmails("ok@acme.test, nope, @x.test").invalid).toEqual(["nope", "@x.test"]);
  });
});

describe("invite tokens", () => {
  it("stores only a hash, and the same token always hashes the same", () => {
    const { token, hash } = newInviteToken();
    expect(token.length).toBeGreaterThanOrEqual(43);
    expect(hash).not.toContain(token);
    expect(hashInviteToken(token)).toBe(hash);
    expect(newInviteToken().token).not.toBe(token);
  });
});
