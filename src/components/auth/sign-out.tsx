"use client";

import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { signOut as demoSignOut } from "@/app/(auth)/actions";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

// Two components, not one with a branch: useClerk() only works under <ClerkProvider>,
// which the root layout renders in Clerk mode only.

function ClerkSignOutItem({ label }: { label: string }) {
  const clerk = useClerk();
  return (
    <DropdownMenuItem onClick={() => clerk.signOut({ redirectUrl: "/" })}>
      <LogOut /> {label}
    </DropdownMenuItem>
  );
}

function DemoSignOutItem({ label }: { label: string }) {
  return (
    <DropdownMenuItem onClick={() => demoSignOut()}>
      <LogOut /> {label}
    </DropdownMenuItem>
  );
}

/** "Sign out" in the account menu, for whichever sign-in this deployment uses. */
export function SignOutItem({ clerk, label }: { clerk: boolean; label: string }) {
  return clerk ? <ClerkSignOutItem label={label} /> : <DemoSignOutItem label={label} />;
}

const linkClass = "text-sm text-muted-foreground hover:text-foreground";

function ClerkSignOutLink() {
  const t = useTranslations("header");
  const clerk = useClerk();
  return (
    <button type="button" className={linkClass} onClick={() => clerk.signOut({ redirectUrl: "/" })}>
      {t("signOut")}
    </button>
  );
}

function DemoSignOutLink() {
  const t = useTranslations("header");
  return (
    <button type="button" className={linkClass} onClick={() => demoSignOut()}>
      {t("signOut")}
    </button>
  );
}

/** A plain "Sign out" text button, for pages outside the app shell (e.g. the plan picker). */
export function SignOutLink({ clerk }: { clerk: boolean }) {
  return clerk ? <ClerkSignOutLink /> : <DemoSignOutLink />;
}

/** Clerk mode only: signs out and comes back to `redirectUrl` (e.g. to switch accounts). */
export function ClerkSignOutButton({ redirectUrl, children }: { redirectUrl: string; children: React.ReactNode }) {
  const clerk = useClerk();
  return (
    <button
      type="button"
      onClick={() => clerk.signOut({ redirectUrl })}
      className={buttonVariants({ variant: "outline", className: "h-10 w-full" })}
    >
      {children}
    </button>
  );
}
