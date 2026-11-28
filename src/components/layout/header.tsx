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
import { cn } from "@/lib/utils";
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
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-4 md:h-16 md:gap-3 md:px-8">
      {/* Phone: the workspace is named here; on wider screens it lives in the sidebar. */}
      <Link href="/dashboard" className="md:hidden" aria-label={tn("home")}>
        <LogoMark />
      </Link>
      <div className="min-w-0 flex-1 md:hidden">
        <p className="truncate text-sm font-semibold">{orgName}</p>
        <p className="eyebrow truncate text-[9.5px] text-muted-foreground">{t("plan", { plan: plan.charAt(0) + plan.slice(1).toLowerCase() })}</p>
      </div>

      <button
        type="button"
        onClick={openSearch}
        className="hidden h-10 w-full max-w-lg items-center gap-2.5 rounded-md border border-input bg-card px-3.5 text-[0.9375rem] text-muted-foreground outline-none transition-colors hover:border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{ts("placeholder")}</span>
        <kbd className="num rounded-sm border bg-muted px-1.5 py-0.5 text-[10px] font-medium">{shortcut}</kbd>
      </button>
      <div className="hidden flex-1 md:block" />

      <Button variant="outline" size="icon-sm" className="md:hidden" aria-label={ts("title")} onClick={openSearch}>
        <Search />
      </Button>

      <LanguageSwitcher />

      <Button
        variant="outline"
        size="icon-sm"
        className="max-sm:hidden md:size-10"
        aria-label={dark ? t("toLight") : t("toDark")}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>

      <Link
        href="/alerts"
        aria-label={openAlerts ? t("alertsOpen", { count: openAlerts }) : t("alerts")}
        className={cn(
          "relative flex h-9 shrink-0 items-center justify-center gap-2 rounded-md border px-2.5 text-[0.9375rem] font-medium outline-none hover:border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-10 md:px-3.5",
          openAlerts > 0 ? "border-rule bg-card text-foreground" : "border-input bg-card text-foreground",
        )}
      >
        <Bell className="size-4 md:hidden" aria-hidden />
        <span className="max-md:hidden">{t("alerts")}</span>
        {openAlerts > 0 && (
          <span className="num flex h-5 min-w-5 items-center justify-center rounded-sm bg-primary px-1 text-[11px] font-semibold text-primary-foreground">{openAlerts > 99 ? "99+" : openAlerts}</span>
        )}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-10 md:text-sm"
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
