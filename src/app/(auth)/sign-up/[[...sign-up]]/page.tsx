import type { Metadata } from "next";
import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Logo } from "@/components/layout/logo";
import { clerkEnabled } from "@/server/lib/env";

export const metadata: Metadata = {
  title: "Create your workspace",
  description: "Create a SpendPilot workspace. Plans from $9 a month, flat, cancel any time.",
};

export default function SignUpPage() {
  // Real sign-up: Clerk creates the account (verified email), then /onboarding
  // asks for the company name. An invite's ?redirect_url wins over that.
  if (clerkEnabled()) {
    return (
      <AuthShell>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/onboarding" />
      </AuthShell>
    );
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo className="text-lg" />
        </Link>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Create your workspace</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Then pick a plan, from $9 a month. Takes about two minutes.
          </p>
          <SignUpForm />
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have a workspace?{" "}
          <Link href="/sign-in" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Demo mode: no password or email check. Real sign-up (Google, Microsoft, magic link) switches on with Clerk.
        </p>
      </div>
    </main>
  );
}
