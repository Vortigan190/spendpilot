import { Button, Heading, Link, Section, Text } from "@react-email/components";
import type { Locale } from "@/i18n/config";
import { translatorFor } from "@/i18n/messages";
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
  locale: Locale;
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

export function dailySubject(locale: Locale, alerts: DailyAlertItem[]): string {
  if (alerts.length === 1) return alerts[0].title;
  const t = translatorFor(locale, "email");
  const renewals = alerts.filter((a) => a.type.startsWith("RENEWAL")).length;
  return renewals === alerts.length
    ? t("subjectRenewals", { count: renewals })
    : t("subjectMixed", { count: alerts.length });
}

/** The one daily email: every renewal and scanner alert for this person, together. */
export default function RenewalReminderEmail({ locale, appUrl, orgName, recipientName, isAdmin, alerts }: RenewalReminderProps) {
  const t = translatorFor(locale, "email");
  const first = recipientName?.split(" ")[0];
  return (
    <EmailLayout
      locale={locale}
      preview={alerts.map((a) => a.title).join(" · ")}
      appUrl={appUrl}
      reason={isAdmin ? t("reasonAdmin", { org: orgName }) : t("reasonOwner", { org: orgName })}
    >
      <Heading as="h1" style={{ fontSize: 20, lineHeight: "28px", color: COLORS.ink, margin: "0 0 4px" }}>
        {first ? t("headingNamed", { name: first, count: alerts.length }) : t("heading", { count: alerts.length })}
      </Heading>
      <Text style={{ fontSize: 14, color: COLORS.muted, margin: "0 0 20px" }}>{t("lede")}</Text>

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
        {t("review")}
      </Button>
    </EmailLayout>
  );
}

RenewalReminderEmail.PreviewProps = {
  locale: "it",
  appUrl: "http://localhost:3000",
  orgName: "Acme Corp",
  recipientName: "Alex Rivera",
  isAdmin: true,
  alerts: [
    {
      id: "1",
      type: "RENEWAL_1_DAY",
      severity: "CRITICAL",
      title: "Ultima occasione: Slack si rinnova il 30 nov",
      message: "125,00 € il 30 nov, e nessuno l'ha controllato. Ultima occasione per disdire o cambiare piano.",
      subscriptionId: "x",
    },
    {
      id: "2",
      type: "RENEWAL_7_DAYS",
      severity: "INFO",
      title: "Figma si rinnova il 4 dic",
      message: "15,00 € il 4 dic. Tienilo, passa a un piano più piccolo o disdici prima di allora.",
      subscriptionId: "y",
    },
  ],
} satisfies RenewalReminderProps;
