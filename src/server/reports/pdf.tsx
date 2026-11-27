import "server-only";
import { Document, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { INTL_LOCALE, type Locale } from "@/i18n/config";
import { formatFor } from "@/i18n/format";
import { translatorFor } from "@/i18n/messages";
import type { MonthlyReport } from "./monthly";

const C = {
  ink: "#0f1a2e",
  muted: "#5a6478",
  line: "#e1e4ea",
  soft: "#eef0f4",
  primary: "#3046b4",
  green: "#1b9e77",
  forecast: "#7a63d9",
  ok: "#0b7f56",
  warning: "#b45309",
  over: "#c93a2e",
};

const s = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontFamily: "Helvetica", fontSize: 9.5, color: C.ink, lineHeight: 1.35 },
  brand: { fontSize: 9, color: C.primary, fontFamily: "Helvetica-Bold", letterSpacing: 0.5 },
  // Big text sets its own line height: the page's would be computed for 9.5pt.
  title: { fontSize: 20, lineHeight: 1.2, fontFamily: "Helvetica-Bold", marginTop: 4 },
  big: { fontSize: 22, lineHeight: 1.2, fontFamily: "Helvetica-Bold", marginTop: 2 },
  mid: { fontSize: 15, lineHeight: 1.2, fontFamily: "Helvetica-Bold", marginTop: 2 },
  swatch: { width: 7, height: 7, borderRadius: 1 },
  sub: { color: C.muted, marginTop: 2 },
  section: { marginTop: 18 },
  h2: { fontSize: 8, color: C.muted, fontFamily: "Helvetica-Bold", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.line, paddingVertical: 4, alignItems: "center" },
  head: { flexDirection: "row", paddingBottom: 3, borderBottomWidth: 0.5, borderBottomColor: C.muted, color: C.muted, fontSize: 8 },
  num: { textAlign: "right" },
  muted: { color: C.muted },
  // Placed from the top: a page-numbered text placed with `bottom` disappears when the page has bottom padding.
  footer: { position: "absolute", top: 808, left: 40, right: 40, fontSize: 8, color: C.muted },
});

/** Helvetica's encoding has no narrow spaces: Intl's U+202F and U+2009 become plain ones. */
const clean = (text: string) => text.replace(/[  ]/g, " ");

function ReportDocument({ r, locale }: { r: MonthlyReport; locale: Locale }) {
  const t = translatorFor(locale, "report");
  const tc = translatorFor(locale, "expenseCategory");
  const tb = translatorFor(locale, "budgets");
  const f = formatFor(locale);
  const money = (n: number, currency = r.currency) => clean(f.money(n, currency));
  const list = (names: string[]) => new Intl.ListFormat(INTL_LOCALE[locale], { style: "long", type: "conjunction" }).format(names);
  const monthName = (key: string) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-15T12:00:00Z`));
  const shortMonth = (key: string) => new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "short", timeZone: "UTC" }).format(new Date(`${key}-15T12:00:00Z`));
  const prevKey = r.trend.length > 1 ? r.trend[r.trend.length - 2].month : null;
  const max = Math.max(1, ...r.trend.map((m) => m.subscriptions + m.expenses));
  const expenseTotal = r.categories.reduce((a, c) => a + c.amount, 0) || 1;
  const LEVEL = { ok: C.ok, warning: C.warning, over: C.over } as const;

  return (
    <Document title={clean(t("docTitle", { month: monthName(r.period) }))} author="SpendPilot" creator="SpendPilot" language={locale}>
      <Page size="A4" style={s.page}>
        <Text style={s.brand}>SPENDPILOT</Text>
        <Text style={s.title}>{clean(t("docTitle", { month: monthName(r.period) }))}</Text>
        <Text style={s.sub}>
          {r.orgName} · {clean(t("generated", { date: f.day(r.generatedAt, true) }))}
        </Text>

        {/* The month in three numbers. */}
        <View style={{ flexDirection: "row", marginTop: 16, gap: 10 }}>
          <View style={{ flex: 1.4, backgroundColor: C.soft, borderRadius: 6, padding: 12 }}>
            <Text style={{ ...s.muted, fontSize: 8.5 }}>{t("totalLabel")}</Text>
            <Text style={s.big}>{money(r.total)}</Text>
            <Text style={{ ...s.muted, fontSize: 8.5, marginTop: 2 }}>
              {r.change !== null && prevKey && r.previous !== null
                ? clean(t("vsPrevious", { change: f.percent(r.change), month: monthName(prevKey), previous: money(r.previous) }))
                : t("vsNone")}
            </Text>
          </View>
          <View style={{ flex: 1, borderWidth: 0.5, borderColor: C.line, borderRadius: 6, padding: 12 }}>
            <Text style={{ ...s.muted, fontSize: 8.5 }}>{t("subsLabel")}</Text>
            <Text style={{ ...s.mid, color: C.primary }}>{money(r.subscriptions)}</Text>
          </View>
          <View style={{ flex: 1, borderWidth: 0.5, borderColor: C.line, borderRadius: 6, padding: 12 }}>
            <Text style={{ ...s.muted, fontSize: 8.5 }}>{t("expensesLabel", { count: r.expenseCount })}</Text>
            <Text style={{ ...s.mid, color: C.ok }}>{money(r.expenses)}</Text>
          </View>
        </View>
        {r.otherCurrencies > 0 && <Text style={{ ...s.muted, fontSize: 8, marginTop: 6 }}>{t("otherCurrencies", { count: r.otherCurrencies })}</Text>}

        {/* Six months, subscriptions under expenses. */}
        <View style={s.section}>
          <Text style={s.h2}>{t("trendTitle")}</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-end", height: 120, gap: 14, borderBottomWidth: 0.5, borderBottomColor: C.muted }}>
            {r.trend.map((m) => {
              const total = m.subscriptions + m.expenses;
              return (
                <View key={m.month} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                  <Text style={{ fontSize: 7.5, color: C.muted, marginBottom: 2 }}>{total ? clean(f.money(total, r.currency, { compact: true })) : ""}</Text>
                  <View style={{ width: "70%", height: (m.expenses / max) * 96, backgroundColor: C.green }} />
                  <View style={{ width: "70%", height: (m.subscriptions / max) * 96, backgroundColor: m.month === r.period ? C.primary : "#97a5e6" }} />
                </View>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: 14, marginTop: 3 }}>
            {r.trend.map((m) => (
              <Text key={m.month} style={{ flex: 1, textAlign: "center", fontSize: 8, color: m.month === r.period ? C.ink : C.muted }}>
                {shortMonth(m.month)}
              </Text>
            ))}
          </View>
          {/* Helvetica has no square glyph: the swatches are boxes. */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, fontSize: 8, color: C.muted }}>
            <View style={{ ...s.swatch, backgroundColor: C.primary }} />
            <Text style={{ marginRight: 8 }}>{t("subsLabel")}</Text>
            <View style={{ ...s.swatch, backgroundColor: C.green }} />
            <Text>{t("expensesLabel", { count: r.expenseCount }).replace(/\s*\(.*\)$/, "")}</Text>
          </View>
        </View>

        {/* Expenses by category, with their share. */}
        <View style={s.section} wrap={false}>
          <Text style={s.h2}>{t("categoriesTitle")}</Text>
          {r.categories.length === 0 ? (
            <Text style={s.muted}>{t("nothing")}</Text>
          ) : (
            <>
              <View style={s.head}>
                <Text style={{ flex: 3 }}>{t("colCategory")}</Text>
                <Text style={{ flex: 1, ...s.num }}>{t("colItems")}</Text>
                <Text style={{ flex: 1.5, ...s.num }}>{t("colAmount")}</Text>
                <Text style={{ flex: 2, paddingLeft: 10 }}>{t("colShare")}</Text>
              </View>
              {r.categories.map((c) => (
                <View key={c.category} style={s.row}>
                  <Text style={{ flex: 3 }}>{tc.has(c.category) ? tc(c.category) : c.category}</Text>
                  <Text style={{ flex: 1, ...s.num }}>{c.count}</Text>
                  <Text style={{ flex: 1.5, ...s.num }}>{money(c.amount)}</Text>
                  <View style={{ flex: 2, paddingLeft: 10, flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <View style={{ height: 5, width: `${Math.max(2, (c.amount / expenseTotal) * 70)}%`, backgroundColor: C.green, borderRadius: 2 }} />
                    <Text style={{ fontSize: 7.5, color: C.muted }}>{clean(f.percent(c.amount / expenseTotal, false))}</Text>
                  </View>
                </View>
              ))}
            </>
          )}
        </View>

        {r.departments.some((d) => d.name) && (
          <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t("departmentsTitle")}</Text>
            {r.departments.map((d) => (
              <View key={d.name ?? "-"} style={s.row}>
                <Text style={{ flex: 3, ...(d.name ? {} : s.muted) }}>{d.name ?? t("noDepartment")}</Text>
                <Text style={{ flex: 1.5, ...s.num }}>{money(d.amount)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={s.section} wrap={false}>
          <Text style={s.h2}>{t("payeesTitle")}</Text>
          {r.payees.length === 0 ? (
            <Text style={s.muted}>{t("nothing")}</Text>
          ) : (
            r.payees.map((p) => (
              <View key={`${p.kind}-${p.name}`} style={s.row}>
                <Text style={{ flex: 3 }}>{p.name}</Text>
                <Text style={{ flex: 1.5, ...s.muted }}>{t(`kind_${p.kind}`)}</Text>
                <Text style={{ flex: 1.5, ...s.num }}>{money(p.amount)}</Text>
              </View>
            ))
          )}
        </View>

        <View style={s.section} wrap={false}>
          <Text style={s.h2}>{t("subsTitle")}</Text>
          <Text>{clean(t("subsActive", { count: r.subs.active, monthly: money(r.subs.monthly) }))}</Text>
          {r.subs.added.length > 0 && <Text style={{ marginTop: 3 }}>{t("subsAdded", { names: list(r.subs.added) })}</Text>}
          {r.subs.ended.length > 0 && <Text style={{ marginTop: 3 }}>{t("subsEnded", { names: list(r.subs.ended) })}</Text>}
          {r.subs.priceUps.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ fontFamily: "Helvetica-Bold", marginBottom: 2 }}>{t("priceUpsTitle")}</Text>
              {r.subs.priceUps.map((p, i) => (
                <Text key={i} style={{ color: C.over }}>
                  {clean(t("priceUp", { name: p.name, from: money(p.from), to: money(p.to) }))}
                </Text>
              ))}
            </View>
          )}
          {r.subs.renewingNext.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ fontFamily: "Helvetica-Bold", marginBottom: 2 }}>{t("renewingTitle")}</Text>
              {r.subs.renewingNext.map((n, i) => (
                <View key={i} style={s.row}>
                  <Text style={{ flex: 1.2, ...s.muted }}>{f.day(n.date)}</Text>
                  <Text style={{ flex: 3 }}>{n.name}</Text>
                  <Text style={{ flex: 1.5, ...s.num }}>{money(n.amount)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {r.budgets.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t("budgetsTitle")}</Text>
            <View style={s.head}>
              <Text style={{ flex: 3 }}>{t("colBudget")}</Text>
              <Text style={{ flex: 1.3 }}>{t("colPeriod")}</Text>
              <Text style={{ flex: 2.2, ...s.num }}>{t("colSpent")}</Text>
              <Text style={{ flex: 1.6, paddingLeft: 10 }}>{t("colStatus")}</Text>
            </View>
            {r.budgets.map((b, i) => (
              <View key={i} style={s.row}>
                <Text style={{ flex: 3 }}>{b.name}</Text>
                <Text style={{ flex: 1.3, ...s.muted }}>{tb(`period${b.period}`)}</Text>
                <Text style={{ flex: 2.2, ...s.num }}>
                  {money(b.spent, b.currency)} / {money(b.amount, b.currency)}
                </Text>
                <Text style={{ flex: 1.6, paddingLeft: 10, color: LEVEL[b.level] }}>
                  {tb(`level${b.level}`)} · {clean(f.percent(b.ratio, false))}
                </Text>
              </View>
            ))}
          </View>
        )}

        {r.deadlines.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.h2}>{t("deadlinesTitle")}</Text>
            {r.deadlines.map((d, i) => (
              <View key={i} style={s.row}>
                <Text style={{ flex: 3 }}>{d.title}</Text>
                <Text style={{ flex: 3, color: d.kind === "notice" ? C.warning : C.muted }}>{t(`deadline_${d.kind}`, { date: f.day(d.date, true) })}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={{ ...s.section, flexDirection: "row", gap: 10 }} wrap={false}>
          <View style={{ flex: 1, borderWidth: 0.5, borderColor: C.line, borderRadius: 6, padding: 10 }}>
            <Text style={s.h2}>{t("unpaidTitle")}</Text>
            <Text>
              {r.unpaid.count === 0
                ? t("unpaidNone")
                : clean(t("unpaid", { count: r.unpaid.count, amount: money(r.unpaid.amount), overdue: r.unpaid.overdue }))}
            </Text>
          </View>
          {r.next && (
            <View style={{ flex: 1, borderWidth: 0.5, borderColor: C.forecast, borderRadius: 6, padding: 10 }}>
              <Text style={{ ...s.h2, color: C.forecast }}>{t("nextTitle")}</Text>
              <Text>
                {r.next.estimate > 0
                  ? clean(t("next", { total: money(r.next.total), scheduled: money(r.next.scheduled), estimate: money(r.next.estimate) }))
                  : clean(t("nextScheduledOnly", { total: money(r.next.total) }))}
              </Text>
            </View>
          )}
        </View>

        {/* One footer line: the first layout pass has no page count yet, so it falls back to the page number. */}
        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) => `SpendPilot · ${t("footer", { org: r.orgName, page: pageNumber, pages: totalPages || pageNumber })}`}
        />
      </Page>
    </Document>
  );
}

/** The report as a PDF, in the reader's language. */
export async function reportPdf(report: MonthlyReport, locale: Locale): Promise<Buffer> {
  return renderToBuffer(<ReportDocument r={report} locale={locale} />);
}

/** "resoconto-spendpilot-2026-10.pdf" / "spendpilot-report-2026-10.pdf" */
export const reportFileName = (period: string, locale: Locale) =>
  locale === "it" ? `resoconto-spendpilot-${period}.pdf` : `spendpilot-report-${period}.pdf`;
