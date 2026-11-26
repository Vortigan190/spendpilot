"use client";

import { useTranslations } from "next-intl";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useFormat } from "@/i18n/use-format";

interface Slice {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
  count: number;
}

/** Donut + legend. Categories past the top five fold into "Everything else". */
export function CategoryBreakdown({ data, currency }: { data: Slice[]; currency: string }) {
  const t = useTranslations("dashboard");
  const f = useFormat();
  const top = data.slice(0, 5);
  const rest = data.slice(5);
  const slices = rest.length
    ? [
        ...top,
        {
          categoryId: "rest",
          name: t("everythingElse"),
          color: "#94a3b8",
          total: rest.reduce((s, r) => s + r.total, 0),
          count: rest.reduce((s, r) => s + r.count, 0),
        },
      ]
    : top;
  const total = slices.reduce((s, r) => s + r.total, 0);

  if (total === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{t("noBreakdown")}</p>;
  }

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="size-36 shrink-0" role="img" aria-label={t("byCategoryAria")}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="total"
              nameKey="name"
              innerRadius="62%"
              outerRadius="100%"
              paddingAngle={2}
              stroke="none"
            >
              {slices.map((s) => (
                <Cell key={s.categoryId ?? "none"} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 13,
              }}
              formatter={(v, name) => [f.money(Number(v), currency), String(name)]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {slices.map((s) => (
          <li key={s.categoryId ?? "none"} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.name}</span>
            <span className="text-xs text-muted-foreground">{Math.round((s.total / total) * 100)}%</span>
            <span className="num w-16 text-right font-medium">{f.money(s.total, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
