import "server-only";
import { getISOWeek, getISOWeekYear } from "date-fns";
import { localeOr } from "@/i18n/messages";
import { hasFeature } from "@/lib/plans";
import { alertText } from "@/server/alerts/copy";
import { EMAIL_TYPES } from "@/server/alerts/deliver";
import { buildWeeklyDigest } from "@/server/alerts/digest";
import { db } from "@/server/lib/db";
import { env } from "@/server/lib/env";
import { decryptToken, encryptToken } from "@/server/lib/token-crypto";
import { getReport } from "@/server/reports/load";
import { computeHealth } from "@/server/services/health-scorer";
import { dominantCurrency } from "@/server/services/spend";
import { audit, listOrgSubscriptions } from "@/server/services/subscriptions";
import { alertsMessage, digestMessage, isWebhookUrl, reportMessage, testMessage, welcomeMessage, type SlackPayload } from "./messages";

type Connection = NonNullable<Awaited<ReturnType<typeof db.slackConnection.findUnique>>>;
export type PostResult = { ok: true } | { ok: false; error: string };

/** A local receiver may stand in for Slack while developing, never in production. */
export const allowLocalWebhooks = () => env.NODE_ENV !== "production";

/** One POST to the webhook. Slack answers "ok", or a short reason such as "no_service" (webhook removed). */
export async function postWebhook(url: string, payload: SlackPayload): Promise<PostResult> {
  if (!isWebhookUrl(url, allowLocalWebhooks())) return { ok: false, error: "invalid_url" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.text()).trim().slice(0, 100);
    return res.ok ? { ok: true } : { ok: false, error: body || `http_${res.status}` };
  } catch {
    return { ok: false, error: "unreachable" };
  }
}

/** The workspace's channel, while its plan includes Slack. */
async function active(organizationId: string) {
  const [org, conn] = await Promise.all([
    db.organization.findUnique({ where: { id: organizationId }, select: { name: true, plan: true } }),
    db.slackConnection.findUnique({ where: { organizationId } }),
  ]);
  if (!org || !conn || !hasFeature(org.plan, "slack")) return null;
  return { org, conn, locale: localeOr(conn.locale) };
}

/** Posts and records how it went: a failure is kept to show on the settings page. */
async function post(conn: Connection, payload: SlackPayload, onSuccess: { lastDigestKey?: string; lastReportPeriod?: string } = {}) {
  const res = await postWebhook(decryptToken(conn.webhookUrl), payload);
  await db.slackConnection.update({
    where: { id: conn.id },
    data: res.ok ? { lastPostedAt: new Date(), lastError: null, ...onSuccess } : { lastError: res.error },
  });
  return res;
}

const openAlerts = (organizationId: string) => ({
  organizationId,
  status: { in: ["PENDING" as const, "SENT" as const] },
  type: { in: [...EMAIL_TYPES] },
});

/**
 * Connects a channel: says hello there first (a URL Slack refuses is never
 * saved), then stores the URL encrypted. Alerts already open are taken as
 * seen, so the channel isn't flooded with old news; the hello counts them.
 */
export async function connectSlack(
  organizationId: string,
  memberId: string,
  input: { url: string; locale: string; channel?: string | null; teamName?: string | null; configurationUrl?: string | null },
): Promise<PostResult> {
  if (!isWebhookUrl(input.url, allowLocalWebhooks())) return { ok: false, error: "invalid_url" };
  const locale = localeOr(input.locale);
  const [org, open] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true } }),
    db.alert.count({ where: openAlerts(organizationId) }),
  ]);
  const hello = await postWebhook(input.url, welcomeMessage(locale, { org: org.name, appUrl: env.NEXT_PUBLIC_APP_URL, openAlerts: open }));
  if (!hello.ok) return hello;

  const now = new Date();
  const data = {
    webhookUrl: encryptToken(input.url),
    channel: input.channel ?? null,
    teamName: input.teamName ?? null,
    configurationUrl: input.configurationUrl ?? null,
    locale,
    connectedById: memberId,
    lastPostedAt: now,
    lastError: null,
  };
  const conn = await db.slackConnection.upsert({ where: { organizationId }, create: { organizationId, ...data }, update: data });
  await db.alert.updateMany({ where: { organizationId, slackAt: null }, data: { slackAt: now } });
  await audit(organizationId, memberId, "slack.connected", "slackConnection", conn.id, { name: input.channel ?? input.teamName ?? "webhook" });
  return { ok: true };
}

export async function sendSlackTest(organizationId: string): Promise<PostResult> {
  const a = await active(organizationId);
  if (!a) return { ok: false, error: "not_connected" };
  return post(a.conn, testMessage(a.locale, { org: a.org.name }));
}

/** Daily: the alerts that appeared since the last post, in one message. */
export async function postSlackAlerts(organizationId: string, now: Date = new Date()) {
  const a = await active(organizationId);
  if (!a?.conn.sendAlerts) return { slack: "off" as const };
  const rows = await db.alert.findMany({
    where: { ...openAlerts(organizationId), slackAt: null },
    select: { id: true, title: true, message: true, copyKey: true, copyParams: true, severity: true },
    orderBy: { createdAt: "asc" },
  });
  if (!rows.length) return { slack: "nothing" as const };
  const alerts = rows.map((r) => ({ ...alertText(a.locale, r), severity: r.severity }));
  const res = await post(a.conn, alertsMessage(a.locale, { org: a.org.name, appUrl: env.NEXT_PUBLIC_APP_URL, alerts }));
  if (res.ok) await db.alert.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { slackAt: now } });
  return { slack: res.ok ? ("posted" as const) : ("failed" as const), alerts: rows.length };
}

/** Mondays: once per ISO week. */
export async function postSlackDigest(organizationId: string, now: Date = new Date()) {
  const a = await active(organizationId);
  if (!a?.conn.sendDigest) return { slack: "off" as const };
  const key = `${getISOWeekYear(now)}-W${String(getISOWeek(now)).padStart(2, "0")}`;
  if (a.conn.lastDigestKey === key) return { slack: "already" as const };
  const subs = await listOrgSubscriptions(organizationId);
  const health = computeHealth(subs, now);
  const digest = buildWeeklyDigest(subs, { score: health.score, grade: health.grade, issues: [] }, now);
  const payload = digestMessage(a.locale, { org: a.org.name, appUrl: env.NEXT_PUBLIC_APP_URL, digest, currency: dominantCurrency(subs) });
  const res = await post(a.conn, payload, { lastDigestKey: key });
  return { slack: res.ok ? ("posted" as const) : ("failed" as const) };
}

/** The 1st: last month's report, once per month. */
export async function postSlackReport(organizationId: string, period: string) {
  const a = await active(organizationId);
  if (!a?.conn.sendReport) return { slack: "off" as const };
  if (a.conn.lastReportPeriod === period) return { slack: "already" as const };
  const { report } = await getReport(organizationId, period);
  const res = await post(a.conn, reportMessage(a.locale, { appUrl: env.NEXT_PUBLIC_APP_URL, report }), { lastReportPeriod: period });
  return { slack: res.ok ? ("posted" as const) : ("failed" as const) };
}
