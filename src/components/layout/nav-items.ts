import {
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  FileSignature,
  FileText,
  Gauge,
  HeartPulse,
  LayoutDashboard,
  type LucideIcon,
  PieChart,
  Receipt,
  RefreshCcw,
  ScanSearch,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";

/** Sections of the sidebar, in order. `nav.group_<key>` names each one; "home" has no heading. */
export const NAV_GROUPS = ["home", "spend", "planning", "control", "tools", "workspace"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export interface NavItem {
  href: string;
  /** Key under "nav" in messages/*.json: `nav.<key>` and `nav.<key>Short`. */
  key: string;
  icon: LucideIcon;
  group: NavGroup;
  /** Not built yet: shown greyed out with a "Soon" tag. */
  soon?: boolean;
  pro?: boolean;
  mobile?: boolean;
  /** Which live count sits next to the label (see the dashboard layout). */
  badge?: "alerts" | "requests";
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard, group: "home", mobile: true },
  { href: "/subscriptions", key: "subscriptions", icon: CreditCard, group: "spend", mobile: true },
  { href: "/expenses", key: "expenses", icon: Receipt, group: "spend", mobile: true },
  { href: "/suppliers", key: "suppliers", icon: Building2, group: "spend" },
  { href: "/contracts", key: "contracts", icon: FileSignature, group: "spend" },
  { href: "/invoices", key: "invoices", icon: FileText, group: "spend", pro: true },
  { href: "/budgets", key: "budgets", icon: Gauge, group: "planning" },
  { href: "/forecast", key: "forecast", icon: TrendingUp, group: "planning" },
  { href: "/renewals", key: "renewals", icon: RefreshCcw, group: "planning" },
  { href: "/calendar", key: "calendar", icon: CalendarDays, group: "planning" },
  { href: "/requests", key: "requests", icon: ClipboardCheck, group: "planning", badge: "requests" },
  { href: "/health", key: "health", icon: HeartPulse, group: "control" },
  { href: "/alerts", key: "alerts", icon: Bell, group: "control", badge: "alerts" },
  { href: "/reports", key: "reports", icon: PieChart, group: "control", pro: true },
  { href: "/scanner", key: "scanner", icon: ScanSearch, group: "tools", mobile: true },
  { href: "/assistant", key: "assistant", icon: Sparkles, group: "tools" },
  { href: "/team", key: "team", icon: Users, group: "workspace" },
  { href: "/settings", key: "settings", icon: Settings, group: "workspace" },
];

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
