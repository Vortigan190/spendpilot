import { describe, expect, it } from "vitest";
import { displayName, identityFromClerkUser, identityFromUserJson, inviteEmailMatches } from "@/server/auth/identity";
import { pickNewOwner } from "@/server/team/rules";

const email = (emailAddress: string, status = "verified") => ({ emailAddress, verification: { status } });

describe("identityFromClerkUser", () => {
  it("uses the verified primary email and the full name", () => {
    const id = identityFromClerkUser({
      id: "user_1",
      firstName: "Mara",
      lastName: "Bianchi",
      primaryEmailAddress: email("Mara@Northwind.test"),
      emailAddresses: [email("Mara@Northwind.test"), email("mara.personal@x.test", "unverified")],
    });
    expect(id).toEqual({
      userId: "user_1",
      email: "mara@northwind.test",
      verifiedEmails: ["mara@northwind.test"],
      name: "Mara Bianchi",
    });
  });

  it("never treats an unverified address as the user's email", () => {
    const id = identityFromClerkUser({
      id: "user_2",
      firstName: null,
      lastName: null,
      primaryEmailAddress: email("new@x.test", "unverified"),
      emailAddresses: [email("new@x.test", "unverified"), email("old@x.test")],
    });
    expect(id.email).toBe("old@x.test");
    expect(id.name).toBeNull();
  });
});

describe("identityFromUserJson (webhook payload)", () => {
  it("finds the primary address by id and keeps only verified ones", () => {
    const id = identityFromUserJson({
      id: "user_3",
      first_name: "Leo",
      last_name: null,
      primary_email_address_id: "idn_2",
      email_addresses: [
        { id: "idn_1", email_address: "leo@old.test", verification: { status: "verified" } },
        { id: "idn_2", email_address: "Leo@New.test", verification: { status: "verified" } },
        { id: "idn_3", email_address: "leo@typo.test", verification: null },
      ],
    });
    expect(id).toEqual({
      userId: "user_3",
      email: "leo@new.test",
      verifiedEmails: ["leo@old.test", "leo@new.test"],
      name: "Leo",
    });
  });
});

describe("inviteEmailMatches", () => {
  it("accepts only a verified address, ignoring case", () => {
    expect(inviteEmailMatches("Ana@Acme.test", ["ana@acme.test"])).toBe(true);
    expect(inviteEmailMatches("ana@acme.test", ["someone@else.test"])).toBe(false);
    expect(inviteEmailMatches("ana@acme.test", [])).toBe(false);
  });
});

describe("displayName", () => {
  it("falls back to the email's local part", () => {
    expect(displayName({ name: null, email: "sam@acme.test" })).toBe("sam");
    expect(displayName({ name: "Sam Patel", email: "sam@acme.test" })).toBe("Sam Patel");
  });
});

describe("pickNewOwner", () => {
  const m = (id: string, role: "ADMIN" | "EDITOR" | "VIEWER", day: number) => ({ id, role, createdAt: new Date(2026, 0, day) });

  it("prefers the longest-standing admin, then editors, then viewers", () => {
    expect(pickNewOwner([m("e", "EDITOR", 1), m("a2", "ADMIN", 5), m("a1", "ADMIN", 3)])?.id).toBe("a1");
    expect(pickNewOwner([m("v", "VIEWER", 1), m("e", "EDITOR", 9)])?.id).toBe("e");
    expect(pickNewOwner([m("v", "VIEWER", 1)])?.id).toBe("v");
  });

  it("returns null when nobody is left", () => {
    expect(pickNewOwner([])).toBeNull();
  });
});
