import type { Metadata } from "next";
import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { getTranslations } from "next-intl/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Logo } from "@/components/layout/logo";
import { clerkEnabled } from "@/server/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signUpTitle"), description: t("signUpDescription") };
}

export default async function SignUpPage() {
  // Real sign-up: Clerk creates the account (verified email), then /onboarding
  // asks for the company name. An invite's ?redirect_url wins over that.
  if (clerkEnabled()) {
    return (
      <AuthShell>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/onboarding" />
      </AuthShell>
    );
  }

  const t = await getTranslations("auth");
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo className="text-lg" />
        </Link>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold">{t("signUpTitle")}</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{t("signUpBody")}</p>
          <SignUpForm />
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {t("haveWorkspace")}{" "}
          <Link href="/sign-in" className="font-medium text-primary hover:underline">
            {t("signIn")}
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {t("demoNoteSignUp")}
        </p>
      </div>
    </main>
  );
}
