// Who is signed in, independent of the auth provider. Pure, so the rules
// (which email counts, whether an invite matches) are unit-tested.

export interface Identity {
  /** Provider user id (Clerk `user_…`). Stored as Member.clerkUserId. */
  userId: string;
  /** Primary email if verified, else the first verified one. */
  email: string | null;
  verifiedEmails: string[];
  name: string | null;
}

/** The slice of a Clerk `User` this app reads. */
export interface ClerkUserLike {
  id: string;
  firstName: string | null;
  lastName: string | null;
  primaryEmailAddress: { emailAddress: string; verification: { status: string } | null } | null;
  emailAddresses: { emailAddress: string; verification: { status: string } | null }[];
}

const verified = (e: { verification: { status: string } | null }) => e.verification?.status === "verified";

export function identityFromClerkUser(u: ClerkUserLike): Identity {
  const verifiedEmails = u.emailAddresses.filter(verified).map((e) => e.emailAddress.toLowerCase());
  const primary = u.primaryEmailAddress && verified(u.primaryEmailAddress) ? u.primaryEmailAddress.emailAddress.toLowerCase() : null;
  const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || null;
  return { userId: u.id, email: primary ?? verifiedEmails[0] ?? null, verifiedEmails, name };
}

/** The slice of Clerk's webhook `UserJSON` (snake_case) this app reads. */
export interface ClerkUserJsonLike {
  id: string;
  first_name: string | null;
  last_name: string | null;
  primary_email_address_id: string | null;
  email_addresses: { id: string; email_address: string; verification: { status: string } | null }[];
}

export function identityFromUserJson(u: ClerkUserJsonLike): Identity {
  const emails = u.email_addresses.map((e) => ({ id: e.id, emailAddress: e.email_address, verification: e.verification }));
  return identityFromClerkUser({
    id: u.id,
    firstName: u.first_name,
    lastName: u.last_name,
    primaryEmailAddress: emails.find((e) => e.id === u.primary_email_address_id) ?? null,
    emailAddresses: emails,
  });
}

/** An invite can only be accepted by someone who proved they own its address. */
export function inviteEmailMatches(inviteEmail: string, verifiedEmails: string[]): boolean {
  const target = inviteEmail.trim().toLowerCase();
  return verifiedEmails.some((e) => e.toLowerCase() === target);
}

/** Display name for a new member: their name, else the part of the email before "@". */
export function displayName(identity: Pick<Identity, "name" | "email">): string {
  return identity.name ?? identity.email?.split("@")[0] ?? "New member";
}
