import { Button, Heading, Text } from "@react-email/components";
import type { Locale } from "@/i18n/config";
import { translatorFor } from "@/i18n/messages";
import { COLORS, EmailLayout } from "./components/email-layout";

export interface TeamInviteProps {
  locale: Locale;
  appUrl: string;
  orgName: string;
  inviterName: string;
  role: "ADMIN" | "MANAGER" | "EDITOR" | "VIEWER";
  inviteUrl: string;
  expiresInDays: number;
}

export const inviteSubject = (p: Pick<TeamInviteProps, "locale" | "inviterName" | "orgName">) =>
  translatorFor(p.locale, "email")("inviteSubject", { inviter: p.inviterName, org: p.orgName });

export default function TeamInviteEmail(p: TeamInviteProps) {
  const t = translatorFor(p.locale, "email");
  return (
    <EmailLayout
      locale={p.locale}
      preview={inviteSubject(p)}
      appUrl={p.appUrl}
      reason={t("inviteReason", { inviter: p.inviterName })}
    >
      <Heading as="h1" style={{ fontSize: 20, lineHeight: "28px", color: COLORS.ink, margin: "0 0 8px" }}>
        {t("inviteHeading", { org: p.orgName })}
      </Heading>
      <Text style={{ fontSize: 15, lineHeight: "23px", color: COLORS.ink, margin: "0 0 4px" }}>
        {t(`inviteAs${p.role}`, { inviter: p.inviterName })}
      </Text>
      <Text style={{ fontSize: 14, lineHeight: "21px", color: COLORS.muted, margin: "0 0 20px" }}>{t("inviteAbout")}</Text>
      <Button
        href={p.inviteUrl}
        style={{
          backgroundColor: COLORS.primary,
          color: "#ffffff",
          borderRadius: 8,
          padding: "11px 18px",
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        {t("inviteAccept")}
      </Button>
      <Text style={{ fontSize: 12, color: COLORS.muted, margin: "16px 0 0" }}>
        {t("inviteExpiry", { days: p.expiresInDays })}
      </Text>
    </EmailLayout>
  );
}

TeamInviteEmail.PreviewProps = {
  locale: "it",
  appUrl: "http://localhost:3000",
  orgName: "Acme Corp",
  inviterName: "Alex Rivera",
  role: "EDITOR",
  inviteUrl: "http://localhost:3000/invite/example-token",
  expiresInDays: 7,
} satisfies TeamInviteProps;
