import { NextResponse, type NextRequest } from "next/server";
import { previewDaily, previewWeekly } from "@/server/alerts/deliver";
import { syncAlerts } from "@/server/alerts/sync";
import { getCurrentMember } from "@/server/auth/session";
import { localeOr } from "@/i18n/messages";

/** Renders, without sending, the email the signed-in person would get. */
export async function GET(request: NextRequest) {
  const member = await getCurrentMember();
  if (!member) return NextResponse.redirect(new URL("/sign-in?next=/alerts", request.url));

  await syncAlerts(member.organizationId);
  const kind = request.nextUrl.searchParams.get("kind") === "weekly" ? "weekly" : "daily";
  const email = kind === "weekly" ? await previewWeekly(member.organizationId, localeOr(member.locale)) : await previewDaily(member.organizationId, member.id);

  if (!email) {
    return new NextResponse(
      `<!doctype html><meta charset="utf-8"><title>No email today</title><body style="font-family:system-ui;padding:40px;color:#4a5565">
       <p><strong>No email today.</strong> Nothing renews in the next 7 days for you, and the scanner has nothing new.</p>
       <p><a href="/alerts">Back to alerts</a></p></body>`,
      { headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }
  // Subject shown above the email, as an inbox would.
  const banner = `<div style="font-family:system-ui;background:#0b1f3a;color:#fff;padding:10px 16px;font-size:13px">Preview · not sent · Subject: <strong>${email.subject.replace(/</g, "&lt;")}</strong></div>`;
  return new NextResponse(email.html.replace(/<body([^>]*)>/, `<body$1>${banner}`), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
