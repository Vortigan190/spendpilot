import {
  Bell,
  CreditCard,
  FileText,
  HeartPulse,
  LayoutDashboard,
  type LucideIcon,
  PieChart,
  ScanSearch,
  Settings,
  Users,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short: string; // label in the mobile bottom bar
  icon: LucideIcon;
  /** Not built yet: shown greyed out with a "Soon" tag. */
  soon?: boolean;
  pro?: boolean;
  mobile?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard, mobile: true },
  { href: "/subscriptions", label: "Subscriptions", short: "Subs", icon: CreditCard, mobile: true },
  { href: "/scanner", label: "Email scanner", short: "Scan", icon: ScanSearch, mobile: true },
  { href: "/team", label: "Team", short: "Team", icon: Users },
  { href: "/health", label: "Health score", short: "Health", icon: HeartPulse, mobile: true },
  { href: "/alerts", label: "Alerts", short: "Alerts", icon: Bell },
  { href: "/invoices", label: "Invoices", short: "Invoices", icon: FileText, soon: true, pro: true },
  { href: "/reports", label: "Reports", short: "Reports", icon: PieChart, soon: true, pro: true },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings },
];
