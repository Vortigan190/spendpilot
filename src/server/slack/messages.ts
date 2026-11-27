// What SpendPilot posts in Slack: Block Kit payloads for an incoming webhook,
// in the language chosen for the channel. Pure, so every message is tested.
import { INTL_LOCALE, type Locale } from "@/i18n/config";
import { formatFor } from "@/i18n/format";
import { translatorFor } from "@/i18n/messages";
import type { WeeklyDigest } from "@/server/alerts/digest";
import type { MonthlyReport } from "@/server/reports/monthly";

type Mrkdwn = { type: "mrkdwn"; text: string };
export type SlackBlock = { type: "section"; text: Mrkdwn } | { type: "context"; elements: Mrkdwn[] } | { type: "divider" };

export interface SlackPayload {
  /** Shown in notifications and where blocks can't be. */
  text: string;
  blocks: SlackBlock[];
}

/** At most this many alerts are spelled out in one post; the rest are counted. */
export const MAX_ALERTS = 10;

/** Webhook URLs as Slack issues them. Nothing else is accepted, so we never post to an arbitrary host. */
const SLACK_WEBHOOK = /^https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]+\/[A-Z0-9]+\/[A-Za-z0-9]+$/;
/** Development only: a local receiver to see the payloads. */
const LOCAL_WEBHOOK = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}\/[\w/-]*$/;

export const isWebhookUrl = (url: string, allowLocal = false) => SLACK_WEBHOOK.test(url) || (allowLocal && LOCAL_WEBHOOK.test(url));

/** Slack reads &, < and > as markup: a name like "<!channel>" must not ping the whole channel. */
export const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const link = (url: string, label: string) => `<${url}|${escape(label).replace(/\|/g, "/")}>`;
const section = (text: string): SlackBlock => ({ type: "section", text: { type: "mrkdwn", text } });
const context = (text: string): SlackBlock => ({ type: "context", elements: [{ type: "mrkdwn", text }] });

const monthName = (locale: Locale, key: string) =>
  new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${key}-15T12:00:00Z`));

export function welcomeMessage(locale: Locale, p: { org: string; appUrl: string; openAlerts: number }): SlackPayload {
  const t = translatorFor(locale, "slack");
  const title = t("welcomeTitle", { org: escape(p.org) });
  return {
    text: title,
    blocks: [
      section(`*${title}*\n${t("welcomeBody")}`),
      context(`${t("welcomeOpen", { count: p.openAlerts })} ${link(`${p.appUrl}/alerts`, t("openAlerts"))}`),
    ],
  };
}

export function testMessage(locale: Locale, p: { org: string }): SlackPayload {
  const t = translatorFor(locale, "slack");
  return { text: t("testTitle"), blocks: [section(`*${t("testTitle")}*\n${t("testBody", { org: escape(p.org) })}`)] };
}

const SEVERITY = { CRITICAL: ":red_circle:", WARNING: ":large_orange_circle:", INFO: ":large_blue_circle:" } as const;
const RANK = { CRITICAL: 0, WARNING: 1, INFO: 2 } as const;

export interface SlackAlert {
  title: string;
  message: string;
  severity: keyof typeof SEVERITY;
}

/** The day's new alerts in one post, the most serious first. */
export function alertsMessage(locale: Locale, p: { org: string; appUrl: string; alerts: SlackAlert[] }): SlackPayload {
  const t = translatorFor(locale, "slack");
  const title = t("alertsTitle", { count: p.alerts.length, org: escape(p.org) });
  const shown = [...p.alerts].sort((a, b) => RANK[a.severity] - RANK[b.severity]).slice(0, MAX_ALERTS);
  const more = p.alerts.length - shown.length;
  return {
    text: title,
    blocks: [
      section(`*${title}*`),
      ...shown.map((a) => section(`${SEVERITY[a.severity]} *${escape(a.title)}*\n${escape(a.message)}`)),
      context([more > 0 ? t("alertsMore", { count: more }) : "", link(`${p.appUrl}/alerts`, t("openAlerts"))].filter(Boolean).join(" · ")),
    ],
  };
}

/** Monday: what the software costs a month, this week's renewals, the health score. */
export function digestMessage(locale: Locale, p: { org: string; appUrl: string; digest: WeeklyDigest; currency: string }): SlackPayload {
  const t = translatorFor(locale, "slack");
  const f = formatFor(locale);
  const d = p.digest;
  const title = t("digestTitle", { org: escape(p.org) });
  const renewals = d.renewals.length
    ? `${t("digestRenewals", { total: f.money(d.renewalsTotal, p.currency) })}\n${d.renewals
        .map((r) => `• ${link(`${p.appUrl}/subscriptions/${r.id}`, r.name)} · ${f.money(r.amount, r.currency)} · ${f.day(r.date)}`)
        .join("\n")}`
    : t("digestQuiet");
  return {
    text: title,
    blocks: [
      section(`*${title}*\n${t("digestLine", { monthly: f.money(d.monthly, p.currency), score: d.health.score, grade: d.health.grade })}`),
      section(renewals),
      context(
        [d.pendingReview > 0 ? t("digestPending", { count: d.pendingReview }) : "", link(`${p.appUrl}/dashboard`, t("openDashboard"))].filter(Boolean).join(" · "),
      ),
    ],
  };
}

/** The 1st: last month's total and a link to the PDF. */
export function reportMessage(locale: Locale, p: { appUrl: string; report: MonthlyReport }): SlackPayload {
  const t = translatorFor(locale, "slack");
  const tr = translatorFor(locale, "report");
  const f = formatFor(locale);
  const r = p.report;
  const prev = r.trend.length > 1 ? r.trend[r.trend.length - 2].month : null;
  const change =
    r.change !== null && prev && r.previous !== null
      ? `${tr("vsPrevious", { change: f.percent(r.change), month: monthName(locale, prev), previous: f.money(r.previous, r.currency) })}.`
      : tr("vsNone");
  const title = t("reportTitle", { month: monthName(locale, r.period), org: escape(r.orgName) });
  return {
    text: title,
    blocks: [
      section(`*${title}*\n${t("reportLine", { total: f.money(r.total, r.currency), change })}`),
      context(link(`${p.appUrl}/reports`, t("reportOpen"))),
    ],
  };
}
