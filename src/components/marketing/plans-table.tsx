import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getFormat } from "@/i18n/server";
import { PLANS, ULTRA, ultraContactHref } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { btn, btnPlain, btnSmall, btnSolid, td, th } from "./styles";

/**
 * What each plan includes, row by row. `from` is the first plan (0 Solo,
 * 1 Starter, 2 Pro, 3 Ultra) that has the feature; `key` is its name under
 * "plans" in the messages. Kept next to src/lib/pricing.ts, which is the source.
 */
const ROWS = [
  { key: "fExpensesBasic", from: 0 },
  { key: "fCalendarView", from: 0 },
  { key: "fScanner", from: 1 },
  { key: "fAlerts", from: 1 },
  { key: "fOwnership", from: 1 },
  { key: "fForecast", from: 1 },
  { key: "fRequests", from: 1 },
  { key: "fAudit", from: 1 },
  { key: "fInvoices", from: 2 },
  { key: "fStatements", from: 2 },
  { key: "fPriceHikes", from: 2 },
  { key: "fReports", from: 2 },
  { key: "fApi", from: 2 },
  { key: "fSlack", from: 2 },
  { key: "fContract", from: 3 },
] as const;

/** The plans as one table: a column each, the featured one on a grey ground. */
export async function PlansTable() {
  const [t, tp, f] = await Promise.all([getTranslations("prospetto"), getTranslations("plans"), getFormat()]);
  const ultraHref = ultraContactHref();
  const columns = [...PLANS.map((p) => ({ name: p.name, featured: !!p.featured })), { name: ULTRA.name, featured: false }];
  const shade = (i: number) => (columns[i].featured ? "bg-paper" : "");
  const users = [tp("lim1user"), tp("lim30"), tp("lim150"), tp("limOver150")];
  const subs = [tp("lim5subs"), t("unlimited"), t("unlimited"), t("unlimited")];
  return (
    <div className="overflow-x-auto border-t-2 border-rule bg-card">
      <table className="w-full min-w-[52rem] border-collapse">
        <thead>
          <tr>
            <th className={cn(th, "w-[30%]")} />
            {columns.map((c, i) => (
              <th key={c.name} scope="col" className={cn(th, "tracking-normal normal-case", shade(i))}>
                <span className="display text-2xl text-foreground">{c.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className={cn(td, "font-normal")}>
              {t("rowFee")}
            </th>
            {PLANS.map((p, i) => (
              <td key={p.key} className={cn(td, "num text-[1.1875rem]", shade(i))}>
                {f.money(p.monthly, "EUR")}
              </td>
            ))}
            <td className={cn(td, "text-[1.0625rem]")}>{t("custom")}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(td, "font-normal")}>
              {t("rowFeeYearly")}
            </th>
            {PLANS.map((p, i) => (
              <td key={p.key} className={cn(td, "num", shade(i))}>
                {f.money(p.annual / 12, "EUR", { cents: (p.annual / 12) % 1 !== 0 })}
              </td>
            ))}
            <td className={td}>{t("custom")}</td>
          </tr>
          <tr>
            <th scope="row" className={cn(td, "font-normal")}>
              {t("rowUsers")}
            </th>
            {users.map((u, i) => (
              <td key={i} className={cn(td, shade(i))}>
                {u}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" className={cn(td, "font-normal")}>
              {t("rowSubs")}
            </th>
            {subs.map((s, i) => (
              <td key={i} className={cn(td, shade(i))}>
                {s}
              </td>
            ))}
          </tr>
          {ROWS.map((r) => (
            <tr key={r.key}>
              <th scope="row" className={cn(td, "font-normal")}>
                {tp(r.key)}
              </th>
              {columns.map((c, i) => (
                <td key={c.name} className={cn(td, shade(i), i < r.from && "text-muted-foreground")}>
                  {i >= r.from ? t("included") : t("notIncluded")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="px-4 py-4" />
            {PLANS.map((p, i) => (
              <td key={p.key} className={cn("px-4 py-4", shade(i))}>
                <Link href="/sign-up" className={cn(btn, btnSmall, "px-4", p.featured ? btnSolid : btnPlain)}>
                  {tp(p.cta)}
                </Link>
              </td>
            ))}
            <td className="px-4 py-4">
              {ultraHref ? (
                <a href={ultraHref} className={cn(btn, btnSmall, btnPlain, "px-4")}>
                  {tp(ULTRA.cta)}
                </a>
              ) : (
                <span className="text-[0.9375rem] text-muted-foreground">{t("contactSoon")}</span>
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
