import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { translatorFor } from "@/i18n/messages";

export const COLORS = {
  ink: "#111827",
  muted: "#6b7280",
  border: "#e5e7eb",
  bg: "#f4f4f6",
  primary: "#4f46e5",
  red: "#dc2626",
  amber: "#b45309",
};

export const MONO = "'JetBrains Mono', Menlo, Consolas, monospace";
const SANS = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function EmailLayout({
  locale,
  preview,
  appUrl,
  reason,
  children,
}: {
  locale: Locale;
  preview: string;
  appUrl: string;
  /** Why this person gets the email (shown in the footer). */
  reason: string;
  children: ReactNode;
}) {
  const t = translatorFor(locale, "email");
  return (
    <Html lang={locale}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: COLORS.bg, fontFamily: SANS, margin: 0, padding: "24px 0" }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "0 16px" }}>
          <Text style={{ fontSize: 15, fontWeight: 600, color: COLORS.ink, margin: "0 0 16px" }}>
            <span style={{ color: COLORS.primary }}>◆</span> SpendPilot
          </Text>
          <Section
            style={{
              backgroundColor: "#ffffff",
              border: `1px solid ${COLORS.border}`,
              borderRadius: 12,
              padding: "28px 28px 20px",
            }}
          >
            {children}
          </Section>
          <Hr style={{ borderColor: COLORS.border, margin: "24px 0 12px" }} />
          <Text style={{ fontSize: 12, lineHeight: "18px", color: COLORS.muted, margin: 0 }}>
            {reason} {t("footerOnce")}{" "}
            <Link href={`${appUrl}/alerts`} style={{ color: COLORS.muted, textDecoration: "underline" }}>
              {t("seeAll")}
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
