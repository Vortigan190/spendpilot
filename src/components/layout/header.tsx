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
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b-[3px] border-line bg-background px-4 md:h-[4.5rem] md:gap-3 md:px-8">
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
        className="hidden h-11 w-full max-w-lg items-center gap-2.5 rounded-full border-[3px] border-line bg-card px-4 text-[0.9375rem] text-muted-foreground outline-none transition-shadow hover:shadow-paper focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring md:flex"
      >
        <Search className="size-4 shrink-0 text-foreground" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-left">{ts("placeholder")}</span>
        <kbd className="stamp bg-sun">{shortcut}</kbd>
      </button>
      <div className="hidden flex-1 md:block" />

      <Button variant="outline" size="icon-sm" className="md:hidden" aria-label={ts("title")} onClick={openSearch}>
        <Search />
      </Button>

      <LanguageSwitcher />

      <Button
        variant="outline"
        size="icon-sm"
        className="max-sm:hidden md:size-11"
        aria-label={dark ? t("toLight") : t("toDark")}
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>

      <Link
        href="/alerts"
        aria-label={openAlerts ? t("alertsOpen", { count: openAlerts }) : t("alerts")}
        className={cn(
          "press-sm relative flex h-9 shrink-0 items-center justify-center gap-2 rounded-full px-2.5 text-[0.9375rem] font-semibold text-ink outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-11 md:border-[3px] md:px-4",
          openAlerts > 0 ? "bg-rose" : "bg-white",
        )}
      >
        <Bell className="size-4 md:hidden" aria-hidden />
        <span className="max-md:hidden">{t("alerts")}</span>
        {openAlerts > 0 && <span className="num text-[0.8125rem]">{openAlerts > 99 ? "99+" : openAlerts}</span>}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          className="press-sm flex size-9 shrink-0 items-center justify-center rounded-full bg-violet text-xs font-semibold text-white outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-11 md:border-[3px] md:text-sm"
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
