import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Logo } from "@/components/layout/logo";

export const metadata: Metadata = {
  title: "Start free",
  description: "Create a SpendPilot workspace. Free for 5 subscriptions, no credit card.",
};

export default function SignUpPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo className="text-lg" />
        </Link>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Start free</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Free for 5 subscriptions, forever. No credit card. Takes about two minutes.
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
