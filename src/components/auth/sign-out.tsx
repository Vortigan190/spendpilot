"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { signOut as demoSignOut } from "@/app/(auth)/actions";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

// Two components, not one with a branch: useClerk() only works under <ClerkProvider>,
// which the root layout renders in Clerk mode only.

function ClerkSignOutItem() {
  const clerk = useClerk();
  return (
    <DropdownMenuItem onClick={() => clerk.signOut({ redirectUrl: "/" })}>
      <LogOut /> Sign out
    </DropdownMenuItem>
  );
}

function DemoSignOutItem() {
  return (
    <DropdownMenuItem onClick={() => demoSignOut()}>
      <LogOut /> Sign out
    </DropdownMenuItem>
  );
}

/** "Sign out" in the account menu, for whichever sign-in this deployment uses. */
export function SignOutItem({ clerk }: { clerk: boolean }) {
  return clerk ? <ClerkSignOutItem /> : <DemoSignOutItem />;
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
