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
import { isActive, NAV_GROUPS, NAV_ITEMS, type NavItem } from "./nav-items";

export interface NavCounts {
  alerts: number;
  /** Purchase requests waiting for this person's decision. */
  requests: number;
}

interface SidebarProps {
  /** The seeded demo workspace note, shown only with demo sign-in. */
  demo: boolean;
  orgName: string;
  plan: string;
  counts: NavCounts;
}

/** The four colours of the squares next to each menu item, in order. */
const SQUARES = ["bg-orange", "bg-pink", "bg-violet", "bg-sun"] as const;

function Count({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <span className="num ml-auto flex h-[22px] min-w-[26px] items-center justify-center rounded-full border-2 border-white bg-pink px-1.5 text-[11.5px] font-semibold text-ink">
      {value > 99 ? "99+" : value}
    </span>
  );
}

function SidebarLink({ item, active, label, soonLabel, count, square }: { item: NavItem; active: boolean; label: string; soonLabel: string; count: number; square: string }) {
  if (item.soon) {
    return (
      <span className="flex min-h-[2.375rem] cursor-not-allowed items-center gap-3 rounded-[14px] px-3.5 text-[15px] text-sidebar-muted/70" title={soonLabel}>
        <span aria-hidden className="size-2.5 shrink-0 rounded-[3px] bg-white/30" />
        <span className="flex-1">{label}</span>
        <span className="eyebrow text-[9px]">{item.pro ? "Pro" : soonLabel}</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-[2.375rem] items-center gap-3 rounded-[14px] px-3.5 text-[15px] outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white",
        active
          ? "border-2 border-ink bg-sun font-semibold text-ink shadow-[3px_3px_0_#ff5a1f]"
          : "border-2 border-transparent font-medium text-sidebar-foreground hover:bg-white/10",
      )}
    >
      <span aria-hidden className={cn("size-2.5 shrink-0 rounded-[3px]", active ? "bg-ink" : square)} />
      <span className="truncate">{label}</span>
      {item.badge && <Count value={count} />}
    </Link>
  );
}

export function Sidebar({ demo, orgName, plan, counts }: SidebarProps) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const th = useTranslations("header");
  const planLabel = plan.charAt(0) + plan.slice(1).toLowerCase();
  const link = (item: NavItem, index: number, bottom = false) => (
    <li key={item.href}>
      <SidebarLink
        item={item}
        active={isActive(pathname, item.href)}
        label={t(item.key)}
        soonLabel={tc("comingSoon")}
        count={item.badge ? counts[item.badge] : 0}
        square={bottom ? "bg-white" : SQUARES[index % SQUARES.length]}
      />
    </li>
  );
  return (
    <aside className="bg-night-menu sticky top-0 hidden h-dvh w-[250px] shrink-0 flex-col gap-4 px-4 py-5 text-white md:flex">
      <Link href="/dashboard" aria-label={t("home")} className="mx-2 w-fit rounded-md outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white">
        <Logo tone="ink" />
      </Link>

      <div
        className="flex shrink-0 items-center justify-between gap-2 rounded-[14px] bg-white px-3.5 py-2.5 font-semibold text-ink shadow-[4px_4px_0_#ff3d8b]"
        title={`${orgName} · ${th("plan", { plan: planLabel })}`}
      >
        <p className="min-w-0 flex-1 truncate text-[15px]">{orgName}</p>
        <span className="stamp shrink-0 bg-sun">{planLabel}</span>
      </div>

      <nav className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1 pb-2 [scrollbar-width:thin] [scrollbar-color:rgb(255_255_255/0.25)_transparent]" aria-label={t("dashboard")}>
        {NAV_GROUPS.filter((g) => g !== "workspace").map((group) => (
          <div key={group}>
            {group !== "home" && <p className="eyebrow px-3.5 pb-1 text-[0.6875rem] text-sidebar-muted">{t(`group_${group}`)}</p>}
            <ul className="space-y-0.5">{NAV_ITEMS.filter((i) => i.group === group).map((item, index) => link(item, index))}</ul>
          </div>
        ))}
        {demo && (
          <div className="rounded-[14px] border-2 border-white/25 bg-white/5 p-3 text-xs text-sidebar-foreground">
            <p className="font-semibold text-white">{th("demoWorkspace")}</p>
            <p className="mt-0.5">{th.rich("demoResets", { cmd: () => <code className="font-mono text-[11px] text-sun">npm run db:seed</code> })}</p>
          </div>
        )}
      </nav>

      {/* Team and settings stay in reach however long the list above grows. */}
      <ul className="shrink-0 space-y-0.5 border-t border-sidebar-border pt-3">{NAV_ITEMS.filter((i) => i.group === "workspace").map((item, index) => link(item, index, true))}</ul>
    </aside>
  );
}

export function MobileNav({ counts }: { counts: NavCounts }) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const items = NAV_ITEMS.filter((i) => i.mobile);
  const more = NAV_ITEMS.filter((i) => !i.mobile);
  const moreActive = more.some((i) => isActive(pathname, i.href));
  return (
    <nav
      aria-label={t("dashboard")}
      className="fixed inset-x-0 bottom-0 z-40 grid border-t-[3px] bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center gap-1 py-2.5 text-[11px]",
              active ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
            )}
          >
            {active && <span aria-hidden className="absolute inset-x-4 -top-[3px] h-[5px] rounded-b-full bg-primary" />}
            <Icon className="size-5" />
            {t(`${item.key}Short`)}
          </Link>
        );
      })}
      {/* Everything that doesn't fit in the bar: Team, Alerts, Settings… */}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "relative flex flex-col items-center gap-1 py-2.5 text-[11px] outline-none",
            moreActive ? "font-semibold text-foreground" : "font-medium text-muted-foreground",
          )}
        >
          {moreActive && <span aria-hidden className="absolute inset-x-4 -top-[3px] h-[5px] rounded-b-full bg-primary" />}
          <Menu className="size-5" />
          {t("more")}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-56">
          {more.map((item) => {
            const Icon = item.icon;
            const count = item.badge ? counts[item.badge] : 0;
            return (
              <DropdownMenuItem key={item.href} disabled={item.soon} onClick={() => router.push(item.href)}>
                <Icon /> {t(item.key)}
                {item.soon && (
                  <span className="ml-auto text-[10px] uppercase text-muted-foreground">
                    {item.pro ? "Pro" : tc("comingSoon")}
                  </span>
                )}
                {count > 0 && <span className="num ml-auto text-xs text-muted-foreground">{count > 99 ? "99+" : count}</span>}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
