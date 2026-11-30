import "server-only";
import { render } from "@react-email/render";
import MonthlyReportEmail, { reportSubject } from "../../../emails/monthly-report";
import type { Locale } from "@/i18n/config";
import { localeOr } from "@/i18n/messages";
import { addMonths } from "@/server/contracts/rules";
import { monthOf } from "@/server/forecast/rules";
import { db } from "@/server/lib/db";
import { env } from "@/server/lib/env";
import { emailConfigured, sendEmail } from "@/server/lib/mailer";
import { availablePeriods, getReport, markEmailed } from "./load";
import type { MonthlyReport } from "./monthly";
import { reportFileName, reportPdf } from "./pdf";

/** The month that just closed. */
export const lastMonth = (now: Date) => monthOf(addMonths(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)), -1));

async function emailFor(report: MonthlyReport, locale: Locale) {
  const element = <MonthlyReportEmail locale={locale} appUrl={env.NEXT_PUBLIC_APP_URL} report={report} />;
  return {
    subject: reportSubject(locale, report),
    html: await render(element),
    text: await render(element, { plainText: true }),
    attachments: [{ filename: reportFileName(report.period, locale), content: await reportPdf(report, locale) }],
  };
}

/**
 * On the 1st: makes last month's report and emails it, PDF attached, to the
 * owner, admins and managers, each in their language. Once per month: a
 * second run finds it already sent.
 */
export async function sendMonthlyReport(organizationId: string, now: Date = new Date()) {
  const period = lastMonth(now);
  if (!(await availablePeriods(organizationId, now)).includes(period)) return { period, skipped: "no data" as const };
  const { report, emailedAt } = await getReport(organizationId, period, { now });
  if (emailedAt) return { period, skipped: "already sent" as const };

  const recipients = await db.member.findMany({
    // Whoever runs the money, and the accountant as a guest reader.
    where: { organizationId, OR: [{ role: { in: ["OWNER", "ADMIN", "MANAGER"] } }, { isAccountant: true }] },
    select: { id: true, email: true, locale: true },
    orderBy: { createdAt: "asc" },
  });
  // One PDF and one email per language.
  const byLocale = new Map<Locale, Awaited<ReturnType<typeof emailFor>>>();
  let delivered = 0;
  for (const m of recipients) {
    const locale = localeOr(m.locale);
    if (!byLocale.has(locale)) byLocale.set(locale, await emailFor(report, locale));
    const res = await sendEmail({ to: m.email, ...byLocale.get(locale)!, idempotencyKey: `report:${period}:${organizationId}:${m.id}` });
    if (res.delivered) delivered += 1;
  }
  // Recorded only when it really went out, so demo runs don't use up the month.
  if (delivered > 0) await markEmailed(organizationId, period, now);
  return { period, recipients: recipients.length, delivered, configured: emailConfigured() };
}
