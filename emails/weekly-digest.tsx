import { Button, Column, Heading, Link, Row, Section, Text } from "@react-email/components";
import type { WeeklyDigest } from "@/server/alerts/digest";
import type { Locale } from "@/i18n/config";
import { formatFor } from "@/i18n/format";
import { translatorFor } from "@/i18n/messages";
import { COLORS, EmailLayout, MONO } from "./components/email-layout";

export interface WeeklyDigestProps {
  locale: Locale;
  appUrl: string;
  orgName: string;
  digest: WeeklyDigest;
}

export function digestSubject(locale: Locale, d: WeeklyDigest): string {
  const t = translatorFor(locale, "email");
  const f = formatFor(locale);
  if (d.renewals.length === 0) return t("digestSubjectQuiet", { monthly: f.money(d.monthly) });
  return t("digestSubject", { count: d.renewals.length, total: f.money(d.renewalsTotal) });
}

const label = { fontSize: 12, color: COLORS.muted, margin: 0, textTransform: "uppercase" as const, letterSpacing: "0.08em" };

/** Monday digest for owners and admins: the total, the week's renewals, the top fixes. */
export default function WeeklyDigestEmail({ locale, appUrl, orgName, digest: d }: WeeklyDigestProps) {
  const t = translatorFor(locale, "email");
  const f = formatFor(locale);
  return (
    <EmailLayout
      locale={locale}
      preview={digestSubject(locale, d)}
      appUrl={appUrl}
      reason={t("digestReason", { org: orgName })}
    >
      <Text style={label}>{t("digestWeek", { org: orgName })}</Text>
      <Heading as="h1" style={{ fontSize: 34, lineHeight: "40px", color: COLORS.ink, margin: "6px 0 0", fontFamily: MONO }}>
        {f.money(d.monthly)}
        <span style={{ fontSize: 16, color: COLORS.muted }}>{t("perMonth")}</span>
      </Heading>
      <Text style={{ fontSize: 14, color: COLORS.muted, margin: "2px 0 20px" }}>
        {t("digestHealth", { score: d.health.score, grade: d.health.grade })}
        {d.pendingReview > 0 && (
          <>
            {" · "}
            <Link href={`${appUrl}/scanner`} style={{ color: COLORS.primary }}>
              {t("digestPending", { count: d.pendingReview })}
            </Link>
          </>
        )}
      </Text>

      <Text style={{ ...label, margin: "0 0 6px" }}>{t("digestRenewing")}</Text>
      {d.renewals.length === 0 ? (
        <Text style={{ fontSize: 14, color: COLORS.muted, margin: "0 0 16px" }}>{t("digestQuiet")}</Text>
      ) : (
        <Section style={{ marginBottom: 16 }}>
          {d.renewals.map((r) => (
            <Row key={r.id} style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <Column style={{ padding: "9px 0", fontSize: 14 }}>
                <Link href={`${appUrl}/subscriptions/${r.id}`} style={{ color: COLORS.ink }}>
                  {r.name}
                </Link>
                <span style={{ color: COLORS.muted }}> · {f.day(r.date)}</span>
              </Column>
              <Column style={{ padding: "9px 0", fontSize: 14, textAlign: "right", fontFamily: MONO }}>
                {f.money(r.amount, r.currency, { cents: true })}
              </Column>
            </Row>
          ))}
        </Section>
      )}

      {d.health.issues.length > 0 && (
        <>
          <Text style={{ ...label, margin: "0 0 6px" }}>{t("digestFix")}</Text>
          {d.health.issues.map((issue) => (
            <Text key={issue} style={{ fontSize: 14, lineHeight: "21px", color: COLORS.ink, margin: "0 0 6px" }}>
              → {issue}
            </Text>
          ))}
        </>
      )}

      <Button
        href={`${appUrl}/dashboard`}
        style={{
          backgroundColor: COLORS.primary,
          color: "#ffffff",
          borderRadius: 8,
          padding: "10px 16px",
          fontSize: 14,
          fontWeight: 600,
          marginTop: 16,
        }}
      >
        {t("digestOpen")}
      </Button>
    </EmailLayout>
  );
}

WeeklyDigestEmail.PreviewProps = {
  locale: "it",
  appUrl: "http://localhost:3000",
  orgName: "Acme Corp",
  digest: {
    monthly: 2841,
    renewals: [
      { id: "a", name: "GitHub", amount: 252, currency: "EUR", date: new Date() },
      { id: "b", name: "Slack", amount: 125, currency: "EUR", date: new Date() },
    ],
    renewalsTotal: 377,
    pendingReview: 2,
    health: { score: 40, grade: "D", issues: ["Paghi 2 strumenti per la chat del team: Microsoft Teams, Slack"] },
  },
} satisfies WeeklyDigestProps;
