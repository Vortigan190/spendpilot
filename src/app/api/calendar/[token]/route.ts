import { NextResponse } from "next/server";
import { formatFor } from "@/i18n/format";
import { localeOr, translatorFor } from "@/i18n/messages";
import { hasFeature } from "@/lib/plans";
import { FEED_DAYS_AHEAD, FEED_DAYS_BACK, hashFeedToken, icsSummary, isFeedToken } from "@/server/calendar/feed";
import { buildIcs } from "@/server/calendar/ics";
import { loadCalendar } from "@/server/calendar/load";
import { db } from "@/server/lib/db";
import { env } from "@/server/lib/env";

// The calendar feed: /api/calendar/<token>.ics. Calendar apps fetch it with no
// cookie and no header, so the token in the address is the whole key: it is
// compared by hash, and a wrong one gets the same 404 as a missing page.

const DAY = 86_400_000;
const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  if (!isFeedToken(token)) return notFound();

  const feed = await db.calendarFeed.findUnique({
    where: { tokenHash: hashFeedToken(token) },
    include: { organization: { select: { id: true, name: true, plan: true } } },
  });
  // A workspace that moved to a plan without the feed stops serving it.
  if (!feed || !hasFeature(feed.organization.plan, "calendarSync")) return notFound();

  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const { events } = await loadCalendar(
    feed.organizationId,
    new Date(today.getTime() - FEED_DAYS_BACK * DAY),
    new Date(today.getTime() + FEED_DAYS_AHEAD * DAY),
    now,
  );

  const locale = localeOr(feed.locale);
  const t = translatorFor(locale, "calendar");
  const f = formatFor(locale);
  const body = buildIcs(events, {
    name: `SpendPilot · ${feed.organization.name}`,
    baseUrl: env.NEXT_PUBLIC_APP_URL.replace(/\/$/, ""),
    now,
    summary: (event) => icsSummary(event, (key, values) => t(key, values), (amount, currency) => f.money(amount, currency, { cents: true })),
  });

  // "Last read" on the settings card; once an hour is plenty.
  if (!feed.lastFetchedAt || now.getTime() - feed.lastFetchedAt.getTime() > 3_600_000) {
    await db.calendarFeed.update({ where: { id: feed.id }, data: { lastFetchedAt: now } });
  }

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="spendpilot.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
