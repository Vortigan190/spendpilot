import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignOutLink } from "@/components/auth/sign-out";
import { Logo } from "@/components/layout/logo";
import { clerkEnabled } from "@/server/lib/env";
import { TRPCReactProvider } from "@/trpc/client";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("choosePlan"))("title"), robots: { index: false } };
}

export default function ChoosePlanLayout({ children }: LayoutProps<"/choose-plan">) {
  return (
    <TRPCReactProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 md:px-8">
          <Logo />
          <SignOutLink clerk={clerkEnabled()} />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 md:px-8">{children}</main>
      </div>
    </TRPCReactProvider>
  );
}
