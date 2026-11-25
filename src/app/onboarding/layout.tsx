import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { requireMember } from "@/server/auth/session";
import { TRPCReactProvider } from "@/trpc/client";

export const metadata: Metadata = { title: "Set up your workspace", robots: { index: false } };

export default async function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  await requireMember();
  return (
    <TRPCReactProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-5">
          <Logo />
          <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
            Skip to dashboard
          </Link>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16">{children}</main>
      </div>
    </TRPCReactProvider>
  );
}
