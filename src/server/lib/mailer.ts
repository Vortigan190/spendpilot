import "server-only";
import { Resend } from "resend";
import { env } from "./env";

export const emailConfigured = () => !!env.RESEND_API_KEY;

let client: Resend | null = null;
const resend = () => (client ??= new Resend(env.RESEND_API_KEY));

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Same key = Resend sends at most once, even if a cron run is retried. */
  idempotencyKey: string;
  attachments?: { filename: string; content: Buffer }[];
}

/** Sends through Resend; without RESEND_API_KEY it only logs (demo mode). */
export async function sendEmail(email: OutgoingEmail): Promise<{ delivered: boolean; id: string | null }> {
  if (!emailConfigured()) {
    const files = email.attachments?.length ? ` attachments=${email.attachments.map((a) => a.filename).join(",")}` : "";
    console.info(`[mail:demo] not sent (no RESEND_API_KEY) to=${email.to} subject="${email.subject}"${files}`);
    return { delivered: false, id: null };
  }
  const { data, error } = await resend().emails.send(
    { from: env.EMAIL_FROM, to: email.to, subject: email.subject, html: email.html, text: email.text, attachments: email.attachments },
    { idempotencyKey: email.idempotencyKey },
  );
  if (error) throw new Error(`Resend: ${error.message}`);
  return { delivered: true, id: data.id };
}
