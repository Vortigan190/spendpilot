import { Button, Heading, Text } from "@react-email/components";
import { INTL_LOCALE, type Locale } from "@/i18n/config";
import { formatFor } from "@/i18n/format";
import { translatorFor } from "@/i18n/messages";
import type { MonthlyReport } from "@/server/reports/monthly";
import { COLORS, EmailLayout, MONO } from "./components/email-layout";

export interface MonthlyReportEmailProps {
  locale: Locale;
  appUrl: string;
  report: MonthlyReport;
}

const monthName = (locale: Locale, key: string) =>
  new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-15T12:00:00Z`));

export function reportSubject(locale: Locale, r: MonthlyReport): string {
  return translatorFor(locale, "email")("reportSubject", {
    org: r.orgName,
    month: monthName(locale, r.period),
    total: formatFor(locale).money(r.total, r.currency),
  });
}

/** On the 1st: last month's total and how it moved; the full report is the attached PDF. */
export default function MonthlyReportEmail({ locale, appUrl, report: r }: MonthlyReportEmailProps) {
  const t = translatorFor(locale, "email");
  const tr = translatorFor(locale, "report");
  const f = formatFor(locale);
  const month = monthName(locale, r.period);
  const prev = r.trend.length > 1 ? r.trend[r.trend.length - 2].month : null;
  const change =
    r.change !== null && prev && r.previous !== null
      ? `${tr("vsPrevious", { change: f.percent(r.change), month: monthName(locale, prev), previous: f.money(r.previous, r.currency) })}.`
      : tr("vsNone");
  return (
    <EmailLayout locale={locale} preview={reportSubject(locale, r)} appUrl={appUrl} reason={t("reasonAdmin", { org: r.orgName })}>
      <Text style={{ fontSize: 12, color: COLORS.muted, margin: 0, textTransform: "uppercase", letterSpacing: "0.08em" }}>{r.orgName}</Text>
      <Heading as="h1" style={{ fontSize: 22, lineHeight: "28px", color: COLORS.ink, margin: "6px 0 0" }}>
        {t("reportHeading", { month })}
      </Heading>
      <Text style={{ fontSize: 34, lineHeight: "40px", color: COLORS.ink, margin: "12px 0 0", fontFamily: MONO }}>{f.money(r.total, r.currency)}</Text>
      <Text style={{ fontSize: 14, color: COLORS.muted, margin: "4px 0 16px" }}>
        {t("reportLede", { month, total: f.money(r.total, r.currency), change })}
      </Text>
      <Text style={{ fontSize: 14, color: COLORS.ink, margin: "0 0 4px" }}>{t("reportAttached")}</Text>
      <Button
        href={`${appUrl}/reports`}
        style={{ backgroundColor: COLORS.primary, color: "#ffffff", borderRadius: 8, padding: "10px 16px", fontSize: 14, fontWeight: 600, marginTop: 16 }}
      >
        {t("reportOpen")}
      </Button>
    </EmailLayout>
  );
}
