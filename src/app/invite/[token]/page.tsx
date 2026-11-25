import type { Metadata } from "next";
import Link from "next/link";
import { ClerkSignOutButton } from "@/components/auth/sign-out";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteEmailMatches } from "@/server/auth/identity";
import { getIdentity } from "@/server/auth/session";
import { clerkEnabled } from "@/server/lib/env";
import { findUsableInvite } from "@/server/team/invites";
import { acceptInviteAction } from "./actions";

export const metadata: Metadata = { title: "Join your team", robots: { index: false } };

const ROLE_COPY = {
  OWNER: "run the workspace",
  ADMIN: "manage the team and every subscription",
  EDITOR: "add and edit subscriptions",
  VIEWER: "see every subscription and what it costs",
} as const;

export default async function InvitePage({ params, searchParams }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { error } = await searchParams;
  const invite = await findUsableInvite(token);
  const clerk = clerkEnabled();
  const identity = clerk && invite ? await getIdentity() : null;
  const here = encodeURIComponent(`/invite/${token}`);
  // CLERK: signed out → sign in first; signed in with another address → switch account.
  const step = !clerk
    ? "join"
    : !identity
      ? "sign-in"
      : inviteEmailMatches(invite?.email ?? "", identity.verifiedEmails)
        ? "join"
        : "wrong-account";

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo className="text-lg" />
        </Link>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          {!invite ? (
            <>
              <h1 className="text-xl font-semibold">This invite link doesn&apos;t work anymore</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {error === "used"
                  ? "Someone already used it."
                  : "It expired, was already used, or the person who sent it cancelled it."}{" "}
                Ask them to send a new one from SpendPilot&apos;s Team page.
              </p>
              <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-6" })}>
                Go to the homepage
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">You&apos;re invited</p>
              <h1 className="mt-1 text-xl font-semibold">Join {invite.organization.name} on SpendPilot</h1>
              <p className="mt-2 text-sm">
                {invite.invitedBy?.name ?? invite.invitedBy?.email ?? "Your team"} invited{" "}
                <strong>{invite.email}</strong> as {invite.role === "VIEWER" ? "a" : "an"} {invite.role.toLowerCase()}, so
                you can {ROLE_COPY[invite.role]}.
              </p>
              {step === "sign-in" && (
                <div className="mt-6 space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Sign in, or create your account, with <strong className="text-foreground">{invite.email}</strong>.
                    You&apos;ll come straight back here.
                  </p>
                  <Link href={`/sign-up?redirect_url=${here}`} className={buttonVariants({ className: "h-10 w-full" })}>
                    Create your account
                  </Link>
                  <Link
                    href={`/sign-in?redirect_url=${here}`}
                    className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}
                  >
                    I already have an account
                  </Link>
                </div>
              )}
              {step === "wrong-account" && (
                <div className="mt-6 space-y-3">
                  <p className="rounded-lg bg-warning/10 p-3 text-sm" role="alert">
                    You&apos;re signed in as <strong>{identity?.email ?? "another account"}</strong>, but this invite is for{" "}
                    <strong>{invite.email}</strong>. Switch accounts, or add and verify {invite.email} in your account
                    settings.
                  </p>
                  <ClerkSignOutButton redirectUrl={`/sign-in?redirect_url=${here}`}>
                    Sign out and switch account
                  </ClerkSignOutButton>
                </div>
              )}
              {step === "join" && (
                <form action={acceptInviteAction} className="mt-6 space-y-4">
                  <input type="hidden" name="token" value={token} />
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Your name</Label>
                    <Input
                      id="name"
                      name="name"
                      autoComplete="name"
                      defaultValue={identity?.name ?? undefined}
                      placeholder={invite.email.split("@")[0]}
                      maxLength={80}
                    />
                  </div>
                  <button type="submit" className={buttonVariants({ className: "h-10 w-full" })}>
                    Join {invite.organization.name}
                  </button>
                </form>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                Expires {invite.expiresAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.
                {clerk ? "" : " Demo mode: joining signs you in right away."}
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
