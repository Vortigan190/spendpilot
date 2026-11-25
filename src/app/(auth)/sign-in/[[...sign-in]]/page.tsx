import type { Metadata } from "next";
import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Logo } from "@/components/layout/logo";
import { initials } from "@/lib/formatters";
import { db } from "@/server/lib/db";
import { clerkEnabled } from "@/server/lib/env";
import { signInAsDemo } from "../../actions";

export const metadata: Metadata = { title: "Sign in" };

const ROLE_HINT: Record<string, string> = {
  OWNER: "Billing, members, everything",
  ADMIN: "Members and all subscriptions",
  EDITOR: "Add and edit subscriptions",
  VIEWER: "Read-only",
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in/[[...sign-in]]">) {
  // Real sign-in: Clerk's form. A ?redirect_url (e.g. an invite link) wins over the fallback.
  if (clerkEnabled()) {
    return (
      <AuthShell>
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/dashboard" />
      </AuthShell>
    );
  }

  const { next } = await searchParams;
  const members = await db.member.findMany({
    where: { organization: { slug: "acme" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true },
  });
  // Workspaces created through demo sign-up, so you can get back into them.
  const others = await db.member.findMany({
    where: { organization: { slug: { not: "acme" } } },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { id: true, name: true, email: true, role: true, organization: { select: { name: true } } },
  });
  const nextValue = typeof next === "string" ? next : "";

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-10 flex justify-center">
          <Logo className="text-lg" />
        </Link>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Try the demo</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in as anyone at Acme Corp, a 14-person team with a messy SaaS stack. Each role sees
            and can change different things.
          </p>

          {members.length === 0 ? (
            <p className="mt-6 rounded-lg bg-muted p-4 text-sm">
              No demo data yet. Run <code className="num">npm run db:seed</code> and reload.
            </p>
          ) : (
            <ul className="mt-6 space-y-2">
              {members.map((m) => (
                <li key={m.id}>
                  <form action={signInAsDemo}>
                    <input type="hidden" name="memberId" value={m.id} />
                    <input type="hidden" name="next" value={nextValue} />
                    <button
                      type="submit"
                      className="group flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary/40 hover:bg-accent"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                        {initials(m.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          {m.name}{" "}
                          <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                            {m.role.toLowerCase()}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {ROLE_HINT[m.role]}
                        </span>
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          {others.length > 0 && (
            <>
              <h2 className="mt-6 text-sm font-semibold">Workspaces you created</h2>
              <ul className="mt-2 space-y-1">
                {others.map((m) => (
                  <li key={m.id}>
                    <form action={signInAsDemo}>
                      <input type="hidden" name="memberId" value={m.id} />
                      <input type="hidden" name="next" value={nextValue} />
                      <button
                        type="submit"
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                      >
                        <span className="min-w-0 truncate">
                          <span className="font-medium">{m.organization.name}</span>
                          <span className="text-muted-foreground"> · {m.name ?? m.email}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">{m.role.toLowerCase()}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link href="/sign-up" className="font-medium text-primary hover:underline">
            Create your own workspace
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Demo mode. Real sign-in (Google, Microsoft, magic link) switches on with Clerk keys.
        </p>
      </div>
    </main>
  );
}
