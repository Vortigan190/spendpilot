import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { CreateWorkspaceForm } from "@/components/onboarding/create-workspace-form";
import { needsPlan } from "@/lib/plans";
import { getCurrentMember, getIdentity } from "@/server/auth/session";
import { clerkEnabled } from "@/server/lib/env";
import { TRPCReactProvider } from "@/trpc/client";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("onboarding"))("title"), robots: { index: false } };
}

export default async function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  const member = await getCurrentMember();

  // Workspace first, then a plan (paid before anything else), then the setup steps.
  if (member && needsPlan(member.organization.plan)) redirect("/choose-plan");

  // CLERK: signed in, but no workspace yet → step 1 is naming the company.
  let content: React.ReactNode = children;
  if (!member) {
    const identity = clerkEnabled() ? await getIdentity() : null;
    if (!identity) redirect("/sign-in");
    content = <CreateWorkspaceForm firstName={identity.name?.split(" ")[0] ?? null} />;
  }

  return (
    <TRPCReactProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-5">
          <Logo />
          {member && (
            <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground">
              {(await getTranslations("onboarding"))("skip")}
            </Link>
          )}
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16">{content}</main>
      </div>
    </TRPCReactProvider>
  );
}
