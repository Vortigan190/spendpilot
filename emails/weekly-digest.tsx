import { Button, Column, Heading, Link, Row, Section, Text } from "@react-email/components";
import type { WeeklyDigest } from "@/server/alerts/digest";
import { formatDate, formatMoney } from "@/lib/formatters";
import { COLORS, EmailLayout, MONO } from "./components/email-layout";

export interface WeeklyDigestProps {
  appUrl: string;
  orgName: string;
  digest: WeeklyDigest;
}

export function digestSubject(d: WeeklyDigest): string {
  if (d.renewals.length === 0) return `Your SaaS week: ${formatMoney(d.monthly)}/mo, nothing renews`;
  return `Your SaaS week: ${d.renewals.length} renewal${d.renewals.length === 1 ? "" : "s"}, ${formatMoney(d.renewalsTotal)} due`;
}

const label = { fontSize: 12, color: COLORS.muted, margin: 0, textTransform: "uppercase" as const, letterSpacing: "0.08em" };

/** Monday digest for owners and admins: the total, the week's renewals, the top fixes. */
export default function WeeklyDigestEmail({ appUrl, orgName, digest: d }: WeeklyDigestProps) {
  return (
    <EmailLayout
      preview={digestSubject(d)}
      appUrl={appUrl}
      reason={`You get the weekly digest as an owner or admin of ${orgName}.`}
    >
      <Text style={label}>{orgName} · this week</Text>
      <Heading as="h1" style={{ fontSize: 34, lineHeight: "40px", color: COLORS.ink, margin: "6px 0 0", fontFamily: MONO }}>
        {formatMoney(d.monthly)}
        <span style={{ fontSize: 16, color: COLORS.muted }}>/mo</span>
      </Heading>
      <Text style={{ fontSize: 14, color: COLORS.muted, margin: "2px 0 20px" }}>
        Health score {d.health.score}/100 ({d.health.grade})
        {d.pendingReview > 0 && (
          <>
            {" · "}
            <Link href={`${appUrl}/scanner`} style={{ color: COLORS.primary }}>
              {d.pendingReview} found by the scanner, waiting for review
            </Link>
          </>
        )}
      </Text>

      <Text style={{ ...label, margin: "0 0 6px" }}>Renewing in the next 7 days</Text>
      {d.renewals.length === 0 ? (
        <Text style={{ fontSize: 14, color: COLORS.muted, margin: "0 0 16px" }}>Nothing. Quiet week.</Text>
      ) : (
        <Section style={{ marginBottom: 16 }}>
          {d.renewals.map((r) => (
            <Row key={r.id} style={{ borderTop: `1px solid ${COLORS.border}` }}>
              <Column style={{ padding: "9px 0", fontSize: 14 }}>
                <Link href={`${appUrl}/subscriptions/${r.id}`} style={{ color: COLORS.ink }}>
                  {r.name}
                </Link>
                <span style={{ color: COLORS.muted }}> · {formatDate(r.date)}</span>
              </Column>
              <Column style={{ padding: "9px 0", fontSize: 14, textAlign: "right", fontFamily: MONO }}>
                {formatMoney(r.amount, r.currency, { cents: true })}
              </Column>
            </Row>
          ))}
        </Section>
      )}

      {d.health.issues.length > 0 && (
        <>
          <Text style={{ ...label, margin: "0 0 6px" }}>Worth fixing</Text>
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
        Open the dashboard
      </Button>
    </EmailLayout>
  );
}

WeeklyDigestEmail.PreviewProps = {
  appUrl: "http://localhost:3000",
  orgName: "Acme Corp",
  digest: {
    monthly: 2841,
    renewals: [
      { id: "a", name: "GitHub", amount: 252, currency: "USD", date: new Date() },
      { id: "b", name: "Slack", amount: 125, currency: "USD", date: new Date() },
    ],
    renewalsTotal: 377,
    pendingReview: 2,
    health: { score: 40, grade: "D", issues: ["You pay for 2 team chat tools: Microsoft Teams, Slack"] },
  },
} satisfies WeeklyDigestProps;
