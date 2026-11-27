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

function Count({ value, tone }: { value: number; tone: "alert" | "quiet" }) {
  if (value <= 0) return null;
  return (
    <span
      className={cn(
        "num ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-semibold",
        tone === "alert" ? "bg-danger text-white" : "bg-white/12 text-sidebar-accent-foreground",
      )}
    >
      {value > 99 ? "99+" : value}
    </span>
  );
}

function SidebarLink({ item, active, label, soonLabel, count }: { item: NavItem; active: boolean; label: string; soonLabel: string; count: number }) {
  const Icon = item.icon;
  if (item.soon) {
    return (
      <span className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-1.5 text-[13px] text-sidebar-muted/70" title={soonLabel}>
        <Icon className="size-4" />
        <span className="flex-1">{label}</span>
        <span className="eyebrow rounded-full bg-white/8 px-1.5 text-[9px]">{item.pro ? "Pro" : soonLabel}</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-md px-3 py-1.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        active
          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
          : "text-sidebar-foreground hover:bg-white/5 hover:text-sidebar-accent-foreground",
      )}
    >
      {/* The brass tick of a ledger tab marks the open page. */}
      {active && <span aria-hidden className="absolute inset-y-1.5 -left-3 w-0.5 rounded-full bg-sidebar-primary" />}
      <Icon className={cn("size-4 shrink-0", active ? "text-sidebar-primary" : "text-sidebar-muted group-hover:text-sidebar-foreground")} />
      <span className="truncate">{label}</span>
      {item.badge && <Count value={count} tone={item.badge === "alerts" ? "alert" : "quiet"} />}
    </Link>
  );
}

export function Sidebar({ demo, orgName, plan, counts }: SidebarProps) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const th = useTranslations("header");
  const planLabel = plan.charAt(0) + plan.slice(1).toLowerCase();
  const link = (item: NavItem) => (
    <li key={item.href}>
      <SidebarLink
        item={item}
        active={isActive(pathname, item.href)}
        label={t(item.key)}
        soonLabel={tc("comingSoon")}
        count={item.badge ? counts[item.badge] : 0}
      />
    </li>
  );
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
      <div className="flex h-14 shrink-0 items-center px-5">
        <Link href="/dashboard" aria-label={t("home")} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <Logo tone="ink" />
        </Link>
      </div>

      <div
        className="mx-3 mb-1 flex items-center gap-2 rounded-lg border border-sidebar-border bg-white/[0.03] px-3 py-2"
        title={`${orgName} · ${th("plan", { plan: planLabel })}`}
      >
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-sidebar-accent-foreground">{orgName}</p>
        <span className="eyebrow shrink-0 text-[9.5px] text-sidebar-primary">{planLabel}</span>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-4 [scrollbar-width:thin] [scrollbar-color:rgb(255_255_255/0.15)_transparent]" aria-label={t("dashboard")}>
        {NAV_GROUPS.filter((g) => g !== "workspace").map((group) => (
          <div key={group} className={group === "home" ? "" : "mt-4"}>
            {group !== "home" && <p className="eyebrow mb-1 px-3 text-[9.5px] text-sidebar-muted">{t(`group_${group}`)}</p>}
            <ul className="space-y-px">{NAV_ITEMS.filter((i) => i.group === group).map(link)}</ul>
          </div>
        ))}
        {demo && (
          <div className="mt-5 rounded-lg border border-sidebar-border bg-white/[0.03] p-3 text-xs text-sidebar-muted">
            <p className="font-medium text-sidebar-accent-foreground">{th("demoWorkspace")}</p>
            <p className="mt-0.5">{th.rich("demoResets", { cmd: () => <code className="font-mono text-[11px] text-sidebar-foreground">npm run db:seed</code> })}</p>
          </div>
        )}
      </nav>

      {/* Team and settings stay in reach however long the list above grows. */}
      <ul className="shrink-0 space-y-px border-t border-sidebar-border px-3 py-2">{NAV_ITEMS.filter((i) => i.group === "workspace").map(link)}</ul>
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
      className="fixed inset-x-0 bottom-0 z-40 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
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
              active ? "font-medium text-primary" : "text-muted-foreground",
            )}
          >
            {active && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 rounded-b-full bg-primary" />}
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
            moreActive ? "font-medium text-primary" : "text-muted-foreground",
          )}
        >
          {moreActive && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 rounded-b-full bg-primary" />}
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
