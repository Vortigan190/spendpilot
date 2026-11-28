"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useOrganization } from "@/hooks/use-organization";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/settings/general", key: "general", adminOnly: false },
  { href: "/settings/billing", key: "billing", adminOnly: false },
  { href: "/settings/departments", key: "departments", adminOnly: false },
  { href: "/settings/projects", key: "projects", adminOnly: false },
  { href: "/settings/integrations", key: "integrations", adminOnly: true },
  { href: "/settings/audit", key: "audit", adminOnly: true },
] as const;

export function SettingsTabs() {
  const t = useTranslations("settings");
  const pathname = usePathname();
  const { isAdmin } = useOrganization();
  const current = useRef<HTMLAnchorElement>(null);
  // On a phone the row scrolls sideways: keep the open tab in view.
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname, isAdmin]);
  return (
    <nav aria-label={t("nav")} className="flex gap-1 overflow-x-auto border-b-2 [scrollbar-width:none]">
      {TABS.filter((tab) => !tab.adminOnly || isAdmin).map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            ref={active ? current : undefined}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-2.5 py-2 text-sm sm:px-3 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground",
              active ? "border-primary font-medium text-foreground" : "border-transparent",
            )}
          >
            {t(tab.key)}
          </Link>
        );
      })}
    </nav>
  );
}
