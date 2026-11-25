import Link from "next/link";
import { Logo } from "@/components/layout/logo";

/** Centered frame for Clerk's sign-in / sign-up forms. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-16">
      <Link href="/">
        <Logo className="text-lg" />
      </Link>
      {children}
    </main>
  );
}
