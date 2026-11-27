import {
  Bell,
  Building2,
  CreditCard,
  FileSignature,
  FileText,
  Gauge,
  HeartPulse,
  LayoutDashboard,
  type LucideIcon,
  PieChart,
  Receipt,
  ScanSearch,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";

export interface NavItem {
  href: string;
  /** Key under "nav" in messages/*.json: `nav.<key>` and `nav.<key>Short`. */
  key: string;
  icon: LucideIcon;
  /** Not built yet: shown greyed out with a "Soon" tag. */
  soon?: boolean;
  pro?: boolean;
  mobile?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard, mobile: true },
  { href: "/subscriptions", key: "subscriptions", icon: CreditCard, mobile: true },
  { href: "/expenses", key: "expenses", icon: Receipt, mobile: true },
  { href: "/suppliers", key: "suppliers", icon: Building2 },
  { href: "/budgets", key: "budgets", icon: Gauge },
  { href: "/forecast", key: "forecast", icon: TrendingUp },
  { href: "/contracts", key: "contracts", icon: FileSignature },
  { href: "/assistant", key: "assistant", icon: Sparkles },
  { href: "/scanner", key: "scanner", icon: ScanSearch, mobile: true },
  { href: "/team", key: "team", icon: Users },
  { href: "/health", key: "health", icon: HeartPulse },
  { href: "/alerts", key: "alerts", icon: Bell },
  { href: "/invoices", key: "invoices", icon: FileText, pro: true },
  { href: "/reports", key: "reports", icon: PieChart, soon: true, pro: true },
  { href: "/settings", key: "settings", icon: Settings },
];
