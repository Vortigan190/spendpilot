const currencyCache = new Map<string, Intl.NumberFormat>();

export function formatMoney(
  amount: number,
  currency = "USD",
  opts: { compact?: boolean; cents?: boolean } = {},
): string {
  const key = `${currency}|${opts.compact}|${opts.cents}`;
  let fmt = currencyCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: opts.compact ? "compact" : "standard",
      minimumFractionDigits: opts.cents ? 2 : 0,
      maximumFractionDigits: opts.compact ? 1 : opts.cents ? 2 : 0,
    });
    currencyCache.set(key, fmt);
  }
  return fmt.format(amount);
}

export function formatPercent(fraction: number, signed = true): string {
  const pct = Math.round(fraction * 100);
  return `${signed && pct > 0 ? "+" : ""}${pct}%`;
}

/** "Nov 7", or "Nov 7, 2027" when the year isn't the current one (or withYear). */
export function formatDate(date: Date | string | null | undefined, withYear = false): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  const showYear = withYear || d.getFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(showYear && { year: "numeric" }),
  });
}

/** "today", "tomorrow", "in 5 days", "3 days ago" */
export function relativeDays(date: Date | string | null | undefined, now = new Date()): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(d) - start(now)) / 86_400_000);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

export const CYCLE_LABEL: Record<string, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  SEMI_ANNUAL: "Every 6 months",
  ANNUAL: "Annual",
  ONE_TIME: "One-time",
  USAGE_BASED: "Usage-based",
  CUSTOM: "Custom",
};

export const CYCLE_SHORT: Record<string, string> = {
  MONTHLY: "/mo",
  QUARTERLY: "/qtr",
  SEMI_ANNUAL: "/6mo",
  ANNUAL: "/yr",
  ONE_TIME: " once",
  USAGE_BASED: "/mo est.",
  CUSTOM: "",
};

export const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  TRIAL: "Trial",
  PAST_DUE: "Past due",
  CANCELLED: "Cancelled",
  PAUSED: "Paused",
  PENDING_REVIEW: "Needs review",
};

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
