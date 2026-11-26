"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { Bell, Moon, Sun, Wrench } from "lucide-react";
import { SignOutItem } from "@/components/auth/sign-out";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials } from "@/lib/formatters";
import { LanguageSwitcher } from "./language-switcher";
import { LogoMark } from "./logo";

interface HeaderProps {
  orgName: string;
  plan: string;
  user: { id: string; name: string | null; email: string; role: string };
  openAlerts: number;
  /** Real sign-in (Clerk) instead of the demo cookie. */
  clerk: boolean;
}

export function Header({ orgName, plan, user, openAlerts, clerk }: HeaderProps) {
  const router = useRouter();
  const t = useTranslations("header");
  const tn = useTranslations("nav");
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur md:gap-3 md:px-8">
      <Link href="/dashboard" className="md:hidden" aria-label={tn("home")}>
        <LogoMark />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{orgName}</p>
        <p className="text-xs text-muted-foreground">
          {t("plan", { plan: plan.charAt(0) + plan.slice(1).toLowerCase() })}
        </p>
      </div>

      <LanguageSwitcher />

      <Button
        variant="ghost"
        size="icon"
        aria-label={dark ? t("toLight") : t("toDark")}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>

      <Link
        href="/alerts"
        aria-label={openAlerts ? t("alertsOpen", { count: openAlerts }) : t("alerts")}
        className="relative flex size-8 items-center justify-center rounded-lg text-foreground hover:bg-muted"
      >
        <Bell className="size-4" />
        {openAlerts > 0 && (
          <span className="num absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
            {openAlerts > 99 ? "99+" : openAlerts}
          </span>
        )}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label={t("accountMenu")}
        >
          {initials(user.name ?? user.email)}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            <p className="mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">{user.role}</p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => router.push(`/team/${user.id}`)}>
            <Wrench /> {t("myTools")}
          </DropdownMenuItem>
          <SignOutItem clerk={clerk} label={t("signOut")} />
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
