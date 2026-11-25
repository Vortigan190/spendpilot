import { Button, Heading, Text } from "@react-email/components";
import { COLORS, EmailLayout } from "./components/email-layout";

export interface TeamInviteProps {
  appUrl: string;
  orgName: string;
  inviterName: string;
  role: "ADMIN" | "EDITOR" | "VIEWER";
  inviteUrl: string;
  expiresInDays: number;
}

const ROLE_COPY: Record<TeamInviteProps["role"], string> = {
  ADMIN: "manage the team and every subscription",
  EDITOR: "add and edit subscriptions",
  VIEWER: "see every subscription and what it costs",
};

export const inviteSubject = (p: Pick<TeamInviteProps, "inviterName" | "orgName">) =>
  `${p.inviterName} invited you to ${p.orgName} on SpendPilot`;

export default function TeamInviteEmail(p: TeamInviteProps) {
  return (
    <EmailLayout
      preview={inviteSubject(p)}
      appUrl={p.appUrl}
      reason={`${p.inviterName} sent this invite to your address. If you didn't expect it, you can ignore it.`}
    >
      <Heading as="h1" style={{ fontSize: 20, lineHeight: "28px", color: COLORS.ink, margin: "0 0 8px" }}>
        Join {p.orgName} on SpendPilot
      </Heading>
      <Text style={{ fontSize: 15, lineHeight: "23px", color: COLORS.ink, margin: "0 0 4px" }}>
        {p.inviterName} invited you as {p.role === "VIEWER" ? "a" : "an"} {p.role.toLowerCase()}, so you can{" "}
        {ROLE_COPY[p.role]}.
      </Text>
      <Text style={{ fontSize: 14, lineHeight: "21px", color: COLORS.muted, margin: "0 0 20px" }}>
        SpendPilot shows the team every SaaS subscription it pays for, who owns it, and when it renews.
      </Text>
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
        Accept the invite
      </Button>
      <Text style={{ fontSize: 12, color: COLORS.muted, margin: "16px 0 0" }}>
        The link works once and expires in {p.expiresInDays} days.
      </Text>
    </EmailLayout>
  );
}

TeamInviteEmail.PreviewProps = {
  appUrl: "http://localhost:3000",
  orgName: "Acme Corp",
  inviterName: "Alex Rivera",
  role: "EDITOR",
  inviteUrl: "http://localhost:3000/invite/example-token",
  expiresInDays: 7,
} satisfies TeamInviteProps;
