import "server-only";
import { env } from "@/server/lib/env";
import type { EmailSource, RawEmail } from "./types";

// Gmail over plain REST (no googleapis dependency). Read-only scope; nothing
// fetched here is stored: messages become RawEmail in memory and are dropped
// once detection has run.

export const GMAIL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
].join(" ");

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

/** Receipt-shaped mail only (spec §2.4, phase 1). */
export function gmailQuery(since: Date): string {
  const days = Math.max(1, Math.ceil((Date.now() - since.getTime()) / 86_400_000));
  return `newer_than:${days}d (receipt OR invoice OR subscription OR payment OR billing OR renewal) -category:social`;
}

export function googleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: GMAIL_SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

async function tokenRequest(body: Record<string, string>): Promise<GoogleTokens> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      ...body,
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status})`);
  return res.json();
}

export const exchangeCode = (code: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: env.GOOGLE_REDIRECT_URI });

export const refreshAccessToken = (refreshToken: string) =>
  tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });

export async function fetchGoogleEmail(accessToken: string): Promise<string> {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Google userinfo failed (${res.status})`);
  const info = (await res.json()) as { email?: string };
  if (!info.email) throw new Error("Google account has no email");
  return info.email;
}

/** GET with retry + exponential backoff on 429 / 5xx. */
async function gmailGet<T>(url: string, token: string, attempt = 0): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 250));
    return gmailGet(url, token, attempt + 1);
  }
  if (!res.ok) throw new Error(`Gmail API ${res.status}`);
  return res.json();
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
  headers?: { name: string; value: string }[];
}

const decode = (data: string) => Buffer.from(data, "base64url").toString("utf8");

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)") // keep links for cancel URLs
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** Prefer text/plain; fall back to stripped HTML. */
export function extractBody(part: GmailPart): string {
  const plain: string[] = [];
  const html: string[] = [];
  const walk = (p: GmailPart) => {
    if (p.body?.data) {
      if (p.mimeType === "text/plain") plain.push(decode(p.body.data));
      else if (p.mimeType === "text/html") html.push(decode(p.body.data));
    }
    p.parts?.forEach(walk);
  };
  walk(part);
  return plain.length ? plain.join("\n") : htmlToText(html.join("\n"));
}

export class GmailSource implements EmailSource {
  constructor(private accessToken: string) {}

  async listCandidates(since: Date, max: number): Promise<RawEmail[]> {
    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ q: gmailQuery(since), maxResults: String(Math.min(100, max - ids.length)) });
      if (pageToken) params.set("pageToken", pageToken);
      const page = await gmailGet<{ messages?: { id: string }[]; nextPageToken?: string }>(
        `${API}/messages?${params}`,
        this.accessToken,
      );
      ids.push(...(page.messages ?? []).map((m) => m.id));
      pageToken = page.nextPageToken;
    } while (pageToken && ids.length < max);

    // 10 requests at a time: messages.get costs 5 quota units, so this stays
    // far below Gmail's 250 units per user per second.
    const emails: RawEmail[] = [];
    for (let i = 0; i < ids.length; i += 10) {
      const chunk = ids.slice(i, i + 10);
      const msgs = await Promise.all(
        chunk.map((id) =>
          gmailGet<{ id: string; internalDate: string; payload: GmailPart }>(`${API}/messages/${id}?format=full`, this.accessToken),
        ),
      );
      for (const m of msgs) {
        const header = (n: string) => m.payload.headers?.find((h) => h.name.toLowerCase() === n)?.value ?? "";
        emails.push({
          id: m.id,
          from: header("from"),
          subject: header("subject"),
          date: new Date(Number(m.internalDate)),
          body: extractBody(m.payload),
        });
      }
    }
    return emails;
  }
}
