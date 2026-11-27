"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { Bell, Moon, Search, Sun, Wrench } from "lucide-react";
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
import { openSearch } from "./command-palette";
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

/** "⌘K" on a Mac, "Ctrl K" elsewhere; the server can't know, so it starts with Ctrl. */
function useShortcutLabel() {
  return useSyncExternalStore(
    () => () => {},
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"),
    () => "Ctrl K",
  );
}

export function Header({ orgName, plan, user, openAlerts, clerk }: HeaderProps) {
  const router = useRouter();
  const t = useTranslations("header");
  const tn = useTranslations("nav");
  const ts = useTranslations("search");
  const { resolvedTheme, setTheme } = useTheme();
  // The theme is only known in the browser: until the page has hydrated, draw
  // what the server drew (the light-theme button), then switch.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const dark = hydrated && resolvedTheme === "dark";
  const shortcut = useShortcutLabel();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:gap-3 md:px-8">
      {/* Phone: the workspace is named here; on wider screens it lives in the sidebar. */}
      <Link href="/dashboard" className="md:hidden" aria-label={tn("home")}>
        <LogoMark />
      </Link>
      <div className="min-w-0 flex-1 md:hidden">
        <p className="truncate text-sm font-medium">{orgName}</p>
        <p className="eyebrow truncate text-[9.5px] text-muted-foreground">{t("plan", { plan: plan.charAt(0) + plan.slice(1).toLowerCase() })}</p>
      </div>

      <button
        type="button"
        onClick={openSearch}
        className="hidden h-9 w-full max-w-md items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-sm text-muted-foreground shadow-paper outline-none transition-colors hover:border-ring focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:flex"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{ts("placeholder")}</span>
        <kbd className="rounded border bg-muted px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground">{shortcut}</kbd>
      </button>
      <div className="hidden flex-1 md:block" />

      <Button variant="ghost" size="icon" className="md:hidden" aria-label={ts("title")} onClick={openSearch}>
        <Search />
      </Button>

      <LanguageSwitcher />

      <Button
        variant="ghost"
        size="icon"
        className="max-sm:hidden"
        aria-label={dark ? t("toLight") : t("toDark")}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>

      <Link
        href="/alerts"
        aria-label={openAlerts ? t("alertsOpen", { count: openAlerts }) : t("alerts")}
        className="relative flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Bell className="size-4" />
        {openAlerts > 0 && (
          <span className="num absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white ring-2 ring-background">
            {openAlerts > 99 ? "99+" : openAlerts}
          </span>
        )}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-ink-foreground outline-none ring-1 ring-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label={t("accountMenu")}
        >
          {initials(user.name ?? user.email)}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            <p className="eyebrow mt-1.5 text-[9.5px] text-muted-foreground">{user.role}</p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => router.push(`/team/${user.id}`)}>
            <Wrench /> {t("myTools")}
          </DropdownMenuItem>
          {/* Phone: the theme switch moves in here to leave room for the workspace name. */}
          <DropdownMenuItem className="sm:hidden" onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun /> : <Moon />} {dark ? t("toLight") : t("toDark")}
          </DropdownMenuItem>
          <SignOutItem clerk={clerk} label={t("signOut")} />
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
