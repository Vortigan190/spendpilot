import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ClerkSignOutButton } from "@/components/auth/sign-out";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteEmailMatches } from "@/server/auth/identity";
import { getIdentity } from "@/server/auth/session";
import { getFormat } from "@/i18n/server";
import { clerkEnabled } from "@/server/lib/env";
import { findUsableInvite } from "@/server/team/invites";
import { acceptInviteAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("invite"))("title"), robots: { index: false } };
}

export default async function InvitePage({ params, searchParams }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { error } = await searchParams;
  const invite = await findUsableInvite(token);
  const clerk = clerkEnabled();
  const identity = clerk && invite ? await getIdentity() : null;
  const here = encodeURIComponent(`/invite/${token}`);
  const [t, f] = await Promise.all([getTranslations("invite"), getFormat()]);
  const b = (c: React.ReactNode) => <strong>{c}</strong>;
  const bf = (c: React.ReactNode) => <strong className="text-foreground">{c}</strong>;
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
              <h1 className="text-xl font-semibold">{t("deadTitle")}</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {error === "used" ? t("deadUsed") : t("deadOther")} {t("deadAsk")}
              </p>
              <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-6" })}>
                {t("home")}
              </Link>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{t("invited")}</p>
              <h1 className="mt-1 text-xl font-semibold">{t("joinOn", { org: invite.organization.name })}</h1>
              <p className="mt-2 text-sm">
                {t.rich(`invitedAs${invite.role}`, {
                  who: invite.invitedBy?.name ?? invite.invitedBy?.email ?? t("yourTeam"),
                  email: invite.email,
                  b,
                })}
              </p>
              {step === "sign-in" && (
                <div className="mt-6 space-y-3">
                  <p className="text-sm text-muted-foreground">{t.rich("signInFirst", { email: invite.email, b: bf })}</p>
                  <Link href={`/sign-up?redirect_url=${here}`} className={buttonVariants({ className: "h-10 w-full" })}>
                    {t("createAccount")}
                  </Link>
                  <Link
                    href={`/sign-in?redirect_url=${here}`}
                    className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}
                  >
                    {t("haveAccount")}
                  </Link>
                </div>
              )}
              {step === "wrong-account" && (
                <div className="mt-6 space-y-3">
                  <p className="rounded-lg bg-warning/10 p-3 text-sm" role="alert">
                    {t.rich("wrongAccount", { current: identity?.email ?? t("anotherAccount"), email: invite.email, b })}
                  </p>
                  <ClerkSignOutButton redirectUrl={`/sign-in?redirect_url=${here}`}>
                    {t("switchAccount")}
                  </ClerkSignOutButton>
                </div>
              )}
              {step === "join" && (
                <form action={acceptInviteAction} className="mt-6 space-y-4">
                  <input type="hidden" name="token" value={token} />
                  <div className="space-y-1.5">
                    <Label htmlFor="name">{t("yourName")}</Label>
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
                    {t("join", { org: invite.organization.name })}
                  </button>
                </form>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                {t("expires", { date: f.day(invite.expiresAt) })}
                {clerk ? "" : t("demoJoin")}
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
