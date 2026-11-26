"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { NAV_ITEMS } from "./nav-items";

/** `demo`: the seeded demo workspace note, shown only with demo sign-in. */
export function Sidebar({ demo }: { demo: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const th = useTranslations("header");
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
      <div className="flex h-16 items-center px-5">
        <Link href="/dashboard" aria-label={t("home")}>
          <Logo />
        </Link>
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-2" aria-label={t("dashboard")}>
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          if (item.soon) {
            return (
              <span
                key={item.href}
                className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/60"
                title={tc("comingSoon")}
              >
                <Icon className="size-4" />
                <span className="flex-1">{t(item.key)}</span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
                  {item.pro ? "Pro" : tc("comingSoon")}
                </span>
              </span>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-muted hover:text-sidebar-foreground",
              )}
            >
              <Icon className="size-4" />
              {t(item.key)}
            </Link>
          );
        })}
      </nav>
      {demo && (
        <div className="m-3 rounded-lg border bg-accent/50 p-3 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">{th("demoWorkspace")}</p>
          <p className="mt-0.5">
            {th.rich("demoResets", { cmd: () => <code className="num">npm run db:seed</code> })}
          </p>
        </div>
      )}
    </aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const items = NAV_ITEMS.filter((i) => i.mobile);
  const more = NAV_ITEMS.filter((i) => !i.mobile);
  const moreActive = more.some((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  return (
    <nav
      aria-label={t("dashboard")}
      className="fixed inset-x-0 bottom-0 z-40 grid border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 py-2.5 text-[11px]",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="size-5" />
            {t(`${item.key}Short`)}
          </Link>
        );
      })}
      {/* Everything that doesn't fit in the bar: Team, Alerts, Settings… */}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "flex flex-col items-center gap-1 py-2.5 text-[11px] outline-none",
            moreActive ? "text-primary" : "text-muted-foreground",
          )}
        >
          <Menu className="size-5" />
          {t("more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-52">
          {more.map((item) => {
            const Icon = item.icon;
            return (
              <DropdownMenuItem key={item.href} disabled={item.soon} onClick={() => router.push(item.href)}>
                <Icon /> {t(item.key)}
                {item.soon && (
                  <span className="ml-auto text-[10px] uppercase text-muted-foreground">
                    {item.pro ? "Pro" : tc("comingSoon")}
                  </span>
                )}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
