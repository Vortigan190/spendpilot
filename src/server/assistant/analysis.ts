// The arithmetic behind the assistant's tools: totals by group, period
// comparisons, unusual expenses. Pure and unit-tested; the tools fetch the
// rows and the model only ever sees these results.
import { nameKey } from "@/server/suppliers/rules";

export interface Row {
  id: string;
  description: string;
  amount: number;
  currency: string;
  expenseDate: Date;
  status: string;
  category: string;
  supplierId: string | null;
  supplierName: string | null;
  departmentName: string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
export const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** "2026-11-31" (a model asking for "the end of November") means 30 November, not 1 December. */
export function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1, Math.min(Math.max(d, 1), last)));
}
const DAY = 86_400_000;

/** Totals per currency, biggest first: amounts in different currencies are never added. */
export function totalsByCurrency(rows: Pick<Row, "amount" | "currency">[]) {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.currency, (map.get(r.currency) ?? 0) + r.amount);
  return [...map.entries()].map(([currency, total]) => ({ currency, total: round2(total) })).sort((a, b) => b.total - a.total);
}

export type GroupBy = "category" | "department" | "supplier";

const keyOf = (r: Row, by: GroupBy) =>
  by === "category" ? r.category : by === "department" ? (r.departmentName ?? "(none)") : (r.supplierName ?? "(none)");

/** Rows grouped by category, department or supplier, with count and totals per currency. */
export function breakdown(rows: Row[], by: GroupBy) {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = keyOf(r, by);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([group, items]) => ({ group, count: items.length, totals: totalsByCurrency(items) }))
    .sort((a, b) => (b.totals[0]?.total ?? 0) - (a.totals[0]?.total ?? 0));
}

/** Two periods side by side: totals, change, and the groups that moved most (same currency only). */
export function comparePeriods(first: Row[], second: Row[], by: GroupBy | null) {
  const t1 = totalsByCurrency(first);
  const t2 = totalsByCurrency(second);
  const currencies = [...new Set([...t1, ...t2].map((t) => t.currency))];
  const totals = currencies.map((currency) => {
    const a = t1.find((t) => t.currency === currency)?.total ?? 0;
    const b = t2.find((t) => t.currency === currency)?.total ?? 0;
    return { currency, first: a, second: b, change: round2(b - a), changePct: a > 0 ? round2(((b - a) / a) * 100) : null };
  });
  if (!by) return { totals, groups: [] };
  const main = totals.sort((a, b) => b.first + b.second - (a.first + a.second))[0]?.currency;
  const sum = (rows: Row[], k: string) =>
    round2(rows.filter((r) => r.currency === main && keyOf(r, by) === k).reduce((s, r) => s + r.amount, 0));
  const keys = [...new Set([...first, ...second].filter((r) => r.currency === main).map((r) => keyOf(r, by)))];
  const groups = keys
    .map((group) => {
      const a = sum(first, group);
      const b = sum(second, group);
      return { group, currency: main, first: a, second: b, change: round2(b - a) };
    })
    .sort((x, y) => Math.abs(y.change) - Math.abs(x.change))
    .slice(0, 12);
  return { totals, groups };
}

function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const brief = (r: Row) => ({
  date: ymd(r.expenseDate),
  description: r.description,
  supplier: r.supplierName,
  category: r.category,
  amount: r.amount,
  currency: r.currency,
});

/**
 * Expenses worth a second look in the last `lookbackDays`:
 * - large: at least 3x the usual (median) amount for its category over the
 *   past year, and at least 50, when the category has 3+ expenses to compare;
 * - repeated: same supplier (or same description) and same amount within 7
 *   days, a likely double payment or double entry.
 * `rows` should cover the past year; cancelled ones are ignored.
 */
export function unusualExpenses(rows: Row[], now: Date, lookbackDays: number) {
  const live = rows.filter((r) => r.status !== "CANCELLED");
  const since = now.getTime() - lookbackDays * DAY;
  const recent = live.filter((r) => r.expenseDate.getTime() >= since);

  const byCategory = new Map<string, number[]>();
  for (const r of live) {
    const k = `${r.category}|${r.currency}`;
    byCategory.set(k, [...(byCategory.get(k) ?? []), r.amount]);
  }
  const large = recent
    .filter((r) => {
      const sample = byCategory.get(`${r.category}|${r.currency}`) ?? [];
      if (sample.length < 3) return false;
      const usual = median(sample);
      return r.amount >= 50 && r.amount >= usual * 3;
    })
    .map((r) => ({ ...brief(r), usualForCategory: round2(median(byCategory.get(`${r.category}|${r.currency}`)!)) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);

  const repeated: { first: ReturnType<typeof brief>; second: ReturnType<typeof brief> }[] = [];
  const sorted = [...recent].sort((a, b) => a.expenseDate.getTime() - b.expenseDate.getTime());
  const who = (r: Row) => r.supplierId ?? `d:${nameKey(r.description)}`;
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (b.expenseDate.getTime() - a.expenseDate.getTime() > 7 * DAY) break;
      if (who(a) === who(b) && a.currency === b.currency && Math.round(a.amount * 100) === Math.round(b.amount * 100)) {
        repeated.push({ first: brief(a), second: brief(b) });
      }
    }
  }
  return { large, repeated: repeated.slice(0, 10) };
}
