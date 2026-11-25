import { Button, Heading, Link, Section, Text } from "@react-email/components";
import { COLORS, EmailLayout } from "./components/email-layout";

export interface DailyAlertItem {
  id: string;
  type: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  title: string;
  message: string;
  subscriptionId: string | null;
}

export interface RenewalReminderProps {
  appUrl: string;
  orgName: string;
  recipientName: string | null;
  isAdmin: boolean;
  alerts: DailyAlertItem[];
}

const DOT: Record<DailyAlertItem["severity"], string> = {
  CRITICAL: COLORS.red,
  WARNING: COLORS.amber,
  INFO: COLORS.primary,
};

export function dailySubject(alerts: DailyAlertItem[]): string {
  if (alerts.length === 1) return alerts[0].title;
  const renewals = alerts.filter((a) => a.type.startsWith("RENEWAL")).length;
  return renewals === alerts.length
    ? `${renewals} SaaS renewals coming up`
    : `${alerts.length} things to check in your SaaS stack`;
}

/** The one daily email: every renewal and scanner alert for this person, together. */
export default function RenewalReminderEmail({ appUrl, orgName, recipientName, isAdmin, alerts }: RenewalReminderProps) {
  const first = recipientName?.split(" ")[0];
  return (
    <EmailLayout
      preview={alerts.map((a) => a.title).join(" · ")}
      appUrl={appUrl}
      reason={
        isAdmin
          ? `You get this as an owner or admin of ${orgName}.`
          : `You get this because you own these tools at ${orgName}.`
      }
    >
      <Heading as="h1" style={{ fontSize: 20, lineHeight: "28px", color: COLORS.ink, margin: "0 0 4px" }}>
        {first ? `${first}, ` : ""}
        {alerts.length === 1 ? "one thing to check" : `${alerts.length} things to check`}
      </Heading>
      <Text style={{ fontSize: 14, color: COLORS.muted, margin: "0 0 20px" }}>
        Decide before the money leaves, not after.
      </Text>

      {alerts.map((a) => (
        <Section key={a.id} style={{ borderTop: `1px solid ${COLORS.border}`, padding: "14px 0" }}>
          <Text style={{ fontSize: 15, fontWeight: 600, color: COLORS.ink, margin: 0 }}>
            <span style={{ color: DOT[a.severity] }}>●</span>{" "}
            {a.subscriptionId ? (
              <Link href={`${appUrl}/subscriptions/${a.subscriptionId}`} style={{ color: COLORS.ink }}>
                {a.title}
              </Link>
            ) : (
              a.title
            )}
          </Text>
          <Text style={{ fontSize: 14, lineHeight: "21px", color: COLORS.muted, margin: "4px 0 0" }}>{a.message}</Text>
        </Section>
      ))}

      <Button
        href={`${appUrl}/alerts`}
        style={{
          backgroundColor: COLORS.primary,
          color: "#ffffff",
          borderRadius: 8,
          padding: "10px 16px",
          fontSize: 14,
          fontWeight: 600,
          marginTop: 12,
        }}
      >
        Review in SpendPilot
      </Button>
    </EmailLayout>
  );
}

RenewalReminderEmail.PreviewProps = {
  appUrl: "http://localhost:3000",
  orgName: "Acme Corp",
  recipientName: "Alex Rivera",
  isAdmin: true,
  alerts: [
    {
      id: "1",
      type: "RENEWAL_1_DAY",
      severity: "CRITICAL",
      title: "Last call: Slack renews on Nov 30",
      message: "$125.00 on Nov 30, and nobody has reviewed it. Last chance to cancel or change the plan.",
      subscriptionId: "x",
    },
    {
      id: "2",
      type: "RENEWAL_7_DAYS",
      severity: "INFO",
      title: "Figma renews on Dec 4",
      message: "$15.00 on Dec 4. Keep it, downgrade, or cancel before then.",
      subscriptionId: "y",
    },
  ],
} satisfies RenewalReminderProps;
