// The calendar feed as iCalendar text (RFC 5545), for Google Calendar,
// Outlook and Apple Calendar to subscribe to. Every event is an all-day one.
// Pure: the caller supplies the wording, so the same code serves any language.
import type { CalendarEvent } from "@/lib/calendar";

export interface IcsOptions {
  /** The calendar's name in the reader's app: "SpendPilot · Acme Corp". */
  name: string;
  /** Where the event links point: "https://app.example.com". */
  baseUrl: string;
  /** When this copy was made. */
  now: Date;
  /** The event's title in the reader's language: "Renewal: Slack · €125.00". */
  summary: (event: CalendarEvent) => string;
}

/** Text values escape backslash, semicolon, comma and line breaks. */
export function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const encoder = new TextEncoder();

/** Lines are at most 75 octets; longer ones continue on the next line after a space. Never splits a character. */
export function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  let size = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
      limit = 74; // the leading space of a continuation counts
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compact = (day: string) => day.replace(/-/g, "");

/** The day after a "YYYY-MM-DD" key: an all-day event ends where the next day starts. */
function nextDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return new Date(d.getTime() + 86_400_000).toISOString().slice(0, 10);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildIcs(events: CalendarEvent[], options: IcsOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SpendPilot//Payment calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(options.name)}`,
    // Ask calendar apps to look again a few times a day (they decide in the end).
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  const dtstamp = stamp(options.now);
  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@spendpilot`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${compact(event.date)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(event.date))}`,
      `SUMMARY:${escapeText(options.summary(event))}`,
      `URL:${options.baseUrl}${event.href}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
