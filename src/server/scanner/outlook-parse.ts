// Outlook / Microsoft 365 mail, the part with no network in it: which messages
// look like receipts, how a Graph message becomes a RawEmail, and how the
// pages are walked. Kept apart from outlook.ts so it can be tested as is.
import type { RawEmail } from "./types";

/** The slice of a Microsoft Graph message this code reads. */
export interface GraphMessage {
  id: string;
  subject?: string | null;
  receivedDateTime: string;
  bodyPreview?: string | null;
  body?: { contentType?: string | null; content?: string | null } | null;
  from?: { emailAddress?: { name?: string | null; address?: string | null } | null } | null;
}

export interface GraphPage {
  value: GraphMessage[];
  "@odata.nextLink"?: string;
}

const GRAPH = "https://graph.microsoft.com/v1.0";

/** Messages read at most in one scan, however few of them turn out to be receipts. */
export const MAX_MESSAGES_READ = 1000;

/**
 * Words that mark a receipt or a bill, in the two languages the product
 * speaks. Gmail filters with a search query; Graph cannot combine a search
 * with a date filter, so Outlook mail is filtered here instead.
 */
const RECEIPT_WORDS =
  /\b(receipts?|invoices?|subscriptions?|payments?|billing|renewals?|ricevut[ae]|fattur[ae]|abbonament[oi]|pagament[oi]|addebit[oi]|rinnov[oi])\b/i;

export function looksLikeReceipt(m: Pick<GraphMessage, "subject" | "bodyPreview" | "body">): boolean {
  return RECEIPT_WORDS.test(`${m.subject ?? ""}\n${m.bodyPreview ?? ""}\n${m.body?.content ?? ""}`);
}

/** First page of mail received since `since`, newest first. Bodies are asked for as plain text (see the Prefer header in outlook.ts). */
export function messagesUrl(since: Date, pageSize = 50): string {
  const params = new URLSearchParams({
    $filter: `receivedDateTime ge ${since.toISOString()}`,
    $orderby: "receivedDateTime desc",
    $top: String(pageSize),
    $select: "id,subject,from,receivedDateTime,bodyPreview,body",
  });
  return `${GRAPH}/me/messages?${params}`;
}

/** Graph honours the request for text bodies, but a stray HTML one is still made readable. */
function plainBody(body: GraphMessage["body"]): string {
  const content = body?.content ?? "";
  if (body?.contentType?.toLowerCase() !== "html") return content.trim();
  return content
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function toRawEmail(m: GraphMessage): RawEmail {
  const sender = m.from?.emailAddress;
  const from = sender?.address ? (sender.name ? `${sender.name} <${sender.address}>` : sender.address) : (sender?.name ?? "");
  return { id: m.id, from, subject: m.subject ?? "", date: new Date(m.receivedDateTime), body: plainBody(m.body) };
}

/**
 * Walks the pages from newest to oldest and keeps the messages that look like
 * receipts, until `max` are found, the mail runs out, or MAX_MESSAGES_READ
 * messages have been read. `fetchPage` does the network call.
 */
export async function collectCandidates(fetchPage: (url: string) => Promise<GraphPage>, since: Date, max: number): Promise<RawEmail[]> {
  const found: RawEmail[] = [];
  let read = 0;
  let url: string | undefined = messagesUrl(since);
  while (url && found.length < max && read < MAX_MESSAGES_READ) {
    const page: GraphPage = await fetchPage(url);
    for (const m of page.value) {
      read += 1;
      if (looksLikeReceipt(m)) found.push(toRawEmail(m));
      if (found.length >= max) break;
    }
    url = page["@odata.nextLink"];
  }
  return found;
}
