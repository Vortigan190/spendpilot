import "server-only";
import { env } from "@/server/lib/env";
import { collectCandidates, type GraphPage } from "./outlook-parse";
import type { EmailSource, RawEmail } from "./types";

// Outlook.com and Microsoft 365 mail over Microsoft Graph, plain REST.
// Read-only scope; nothing fetched here is stored: messages become RawEmail in
// memory and are dropped once detection has run.

/** Mail.Read is read-only; offline_access is what makes Microsoft return a refresh token. */
export const OUTLOOK_SCOPES = ["openid", "email", "offline_access", "https://graph.microsoft.com/User.Read", "https://graph.microsoft.com/Mail.Read"].join(" ");

// "common" accepts both work accounts and personal Outlook.com ones.
const AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0";

export function microsoftAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID!,
    redirect_uri: env.MICROSOFT_REDIRECT_URI,
    response_type: "code",
    response_mode: "query",
    scope: OUTLOOK_SCOPES,
    prompt: "select_account",
    state,
  });
  return `${AUTHORITY}/authorize?${params}`;
}

export interface MicrosoftTokens {
  access_token: string;
  /** Microsoft sends a new one at every refresh: the old one must be replaced. */
  refresh_token?: string;
  expires_in: number;
}

async function tokenRequest(body: Record<string, string>): Promise<MicrosoftTokens> {
  const res = await fetch(`${AUTHORITY}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.MICROSOFT_CLIENT_ID!,
      client_secret: env.MICROSOFT_CLIENT_SECRET!,
      scope: OUTLOOK_SCOPES,
      ...body,
    }),
  });
  if (!res.ok) throw new Error(`Microsoft token request failed (${res.status})`);
  return res.json();
}

export const exchangeMicrosoftCode = (code: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: env.MICROSOFT_REDIRECT_URI });

export const refreshMicrosoftToken = (refreshToken: string) => tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });

/** GET with retry + exponential backoff on 429 / 5xx. Bodies come back as plain text. */
async function graphGet<T>(url: string, token: string, attempt = 0): Promise<T> {
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, prefer: 'outlook.body-content-type="text"' },
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    const wait = Number(res.headers.get("retry-after")) * 1000 || 500 * 2 ** attempt + Math.random() * 250;
    await new Promise((r) => setTimeout(r, Math.min(wait, 10_000)));
    return graphGet(url, token, attempt + 1);
  }
  if (!res.ok) throw new Error(`Microsoft Graph ${res.status}`);
  return res.json();
}

/** The address of the mailbox that was connected. Personal accounts have no `mail`, only the sign-in name. */
export async function fetchMicrosoftEmail(accessToken: string): Promise<string> {
  const me = await graphGet<{ mail?: string | null; userPrincipalName?: string | null }>(
    "https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName",
    accessToken,
  );
  const email = me.mail ?? me.userPrincipalName;
  if (!email) throw new Error("Microsoft account has no email");
  return email.toLowerCase();
}

export class OutlookSource implements EmailSource {
  constructor(private accessToken: string) {}

  listCandidates(since: Date, max: number): Promise<RawEmail[]> {
    return collectCandidates((url) => graphGet<GraphPage>(url, this.accessToken), since, max);
  }
}
