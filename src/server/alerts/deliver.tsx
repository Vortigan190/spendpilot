import "server-only";
import { render } from "@react-email/render";
import { getISOWeek, getISOWeekYear } from "date-fns";
import RenewalReminderEmail, { dailySubject, type DailyAlertItem } from "../../../emails/renewal-reminder";
import WeeklyDigestEmail, { digestSubject } from "../../../emails/weekly-digest";
import { db } from "@/server/lib/db";
import { env } from "@/server/lib/env";
import { emailConfigured, sendEmail } from "@/server/lib/mailer";
import type { Locale } from "@/i18n/config";
import { localeOr, translatorFor } from "@/i18n/messages";
import { alertText } from "./copy";
import { computeHealth, type HealthIssue } from "@/server/services/health-scorer";
import { listOrgSubscriptions } from "@/server/services/subscriptions";
import { buildWeeklyDigest, groupForRecipients, type Recipient } from "./digest";

/** Alert types that go out in the daily email. The rest stay in the app and the digest. */
export const EMAIL_TYPES = [
  "RENEWAL_7_DAYS",
  "RENEWAL_1_DAY",
  "CANCEL_DEADLINE",
  "NEW_SUBSCRIPTION_FOUND",
  "PRICE_INCREASE",
  "BUDGET_WARNING",
  "BUDGET_EXCEEDED",
  "CONTRACT_NOTICE",
  "CONTRACT_ENDING",
] as const;

const ymd = (d: Date) => d.toISOString().slice(0, 10);

async function orgRecipients(orgId: string): Promise<Recipient[]> {
  return db.member.findMany({
    where: { organizationId: orgId },
    select: { id: true, email: true, name: true, role: true, locale: true },
    orderBy: { createdAt: "asc" },
  });
}

async function emailableAlerts(orgId: string, statuses: ("PENDING" | "SENT")[]) {
  const rows = await db.alert.findMany({
    where: { organizationId: orgId, status: { in: statuses }, type: { in: [...EMAIL_TYPES] } },
    include: { subscription: { select: { ownerId: true, nextRenewalDate: true } } },
  });
  // Most urgent first, then soonest renewal.
  const rank = { CRITICAL: 0, WARNING: 1, INFO: 2 } as const;
  const when = (r: (typeof rows)[number]) => r.subscription?.nextRenewalDate?.getTime() ?? Infinity;
  rows.sort((a, b) => rank[a.severity] - rank[b.severity] || when(a) - when(b));
  return rows.map((a) => ({
    id: a.id,
    type: a.type,
    severity: a.severity,
    title: a.title,
    message: a.message,
    copyKey: a.copyKey,
    copyParams: a.copyParams,
    subscriptionId: a.subscriptionId,
    subscriptionOwnerId: a.subscription?.ownerId ?? null,
  }));
}

type StoredAlert = DailyAlertItem & { copyKey: string | null; copyParams: unknown };

async function renderDaily(orgName: string, r: Recipient, stored: StoredAlert[]) {
  const locale = localeOr(r.locale);
  // Each alert's text in this person's language.
  const alerts: DailyAlertItem[] = stored.map(({ copyKey, copyParams, ...a }) => ({
    ...a,
    ...alertText(locale, { title: a.title, message: a.message, copyKey, copyParams }),
  }));
  const props = {
    locale,
    appUrl: env.NEXT_PUBLIC_APP_URL,
    orgName,
    recipientName: r.name,
    isAdmin: r.role === "OWNER" || r.role === "ADMIN" || r.role === "MANAGER",
    alerts,
  };
  const element = <RenewalReminderEmail {...props} />;
  return {
    subject: dailySubject(locale, alerts),
    html: await render(element),
    text: await render(element, { plainText: true }),
  };
}

/** The email this member would get today (used by the preview page). */
export async function previewDaily(orgId: string, memberId: string) {
  const [org, members, alerts] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true } }),
    orgRecipients(orgId),
    emailableAlerts(orgId, ["PENDING", "SENT"]),
  ]);
  const me = members.find((m) => m.id === memberId)!;
  const mine = groupForRecipients(alerts, [me])[0]?.alerts ?? [];
  return mine.length ? renderDaily(org.name, me, mine) : null;
}

/** One aggregated email per person with every pending alert that concerns them. */
export async function sendDailyAlerts(orgId: string, now: Date = new Date()) {
  const [org, members, alerts] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true } }),
    orgRecipients(orgId),
    emailableAlerts(orgId, ["PENDING"]),
  ]);
  if (!alerts.length) return { emails: 0, delivered: false, alerts: 0 };

  const groups = groupForRecipients(alerts, members);
  let delivered = 0;
  for (const g of groups) {
    const email = await renderDaily(org.name, g.recipient, g.alerts);
    const res = await sendEmail({
      to: g.recipient.email,
      ...email,
      idempotencyKey: `daily:${orgId}:${g.recipient.id}:${ymd(now)}`,
    });
    if (res.delivered) delivered += 1;
  }
  // Mark as sent only when emails really left: in demo mode they stay pending.
  if (delivered > 0) {
    const included = [...new Set(groups.flatMap((g) => g.alerts.map((a) => a.id)))];
    await db.alert.updateMany({ where: { id: { in: included } }, data: { status: "SENT", sentAt: now } });
  }
  return { emails: groups.length, delivered: delivered > 0, alerts: alerts.length };
}

const ISSUE_TITLE: Record<HealthIssue["kind"], string> = {
  RENEWAL_UNREVIEWED: "issueRenewalTitle",
  DUPLICATE: "issueDuplicateTitle",
  NO_OWNER: "issueNoOwnerTitle",
  SPEND_SPIKE: "issueSpikeTitle",
  INCOMPLETE_DATA: "issueIncompleteTitle",
};

/** Health issues as sentences, in the language the email goes out in. */
function issueLines(locale: Locale, issues: HealthIssue[]): string[] {
  const t = translatorFor(locale, "health");
  const groups = translatorFor(locale, "dupGroups");
  return issues.map((i) =>
    t(ISSUE_TITLE[i.kind], i.kind === "DUPLICATE" ? { ...i.params, kind: groups(String(i.params.kind)) } : i.params),
  );
}

async function digestFor(orgId: string, now: Date, locale: Locale) {
  const [org, subs] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: orgId }, select: { name: true } }),
    listOrgSubscriptions(orgId),
  ]);
  const health = computeHealth(subs, now);
  const digest = buildWeeklyDigest(
    subs,
    { score: health.score, grade: health.grade, issues: issueLines(locale, health.issues) },
    now,
  );
  const element = <WeeklyDigestEmail locale={locale} appUrl={env.NEXT_PUBLIC_APP_URL} orgName={org.name} digest={digest} />;
  return {
    subject: digestSubject(locale, digest),
    html: await render(element),
    text: await render(element, { plainText: true }),
  };
}

export const previewWeekly = (orgId: string, locale: Locale) => digestFor(orgId, new Date(), locale);

/** Monday digest to owners and admins. Once per ISO week, even if the cron fires twice. */
export async function sendWeeklyDigest(orgId: string, now: Date = new Date()) {
  const key = `digest:${getISOWeekYear(now)}-W${String(getISOWeek(now)).padStart(2, "0")}`;
  const already = await db.alert.findFirst({ where: { organizationId: orgId, dedupeKey: key } });
  if (already) return { skipped: true, emails: 0 };

  const admins = (await orgRecipients(orgId)).filter((m) => m.role === "OWNER" || m.role === "ADMIN" || m.role === "MANAGER");
  // One rendering per language, each admin gets theirs.
  const byLocale = new Map<Locale, Awaited<ReturnType<typeof digestFor>>>();
  let delivered = 0;
  let subject = "";
  for (const m of admins) {
    const locale = localeOr(m.locale);
    if (!byLocale.has(locale)) byLocale.set(locale, await digestFor(orgId, now, locale));
    const email = byLocale.get(locale)!;
    subject ||= email.subject;
    const res = await sendEmail({ to: m.email, ...email, idempotencyKey: `${key}:${orgId}:${m.id}` });
    if (res.delivered) delivered += 1;
  }
  // Recorded only when it really went out, so demo runs don't use up the week.
  if (delivered > 0) {
    await db.alert.create({
      data: {
        organizationId: orgId,
        type: "WEEKLY_DIGEST",
        title: subject,
        message: `Sent to ${delivered} owner${delivered === 1 ? "" : "s"} and admins.`,
        copyKey: "digestSent",
        copyParams: { count: delivered },
        status: "SENT",
        sentAt: now,
        dedupeKey: key,
      },
    });
  }
  return { skipped: false, emails: admins.length, delivered: delivered > 0, configured: emailConfigured() };
}
