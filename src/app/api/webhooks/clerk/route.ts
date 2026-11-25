import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { NextResponse, type NextRequest } from "next/server";
import { removeClerkUser, syncMemberships } from "@/server/auth/clerk-sync";
import { identityFromUserJson } from "@/server/auth/identity";
import { clerkEnabled, env } from "@/server/lib/env";

// Clerk → SpendPilot. Subscribe the endpoint to user.updated and user.deleted.
// New users need no event: they create their workspace on /onboarding, or join one from an invite.

export async function POST(request: NextRequest) {
  if (!clerkEnabled() || !env.CLERK_WEBHOOK_SIGNING_SECRET) {
    return NextResponse.json({ error: "Clerk webhooks are not configured" }, { status: 503 });
  }

  let event: Awaited<ReturnType<typeof verifyWebhook>>;
  try {
    event = await verifyWebhook(request, { signingSecret: env.CLERK_WEBHOOK_SIGNING_SECRET });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  switch (event.type) {
    case "user.updated": {
      const updated = await syncMemberships(identityFromUserJson(event.data));
      return NextResponse.json({ received: true, updated });
    }
    case "user.deleted": {
      if (!event.data.id) return NextResponse.json({ received: true });
      return NextResponse.json({ received: true, ...(await removeClerkUser(event.data.id)) });
    }
    default:
      return NextResponse.json({ received: true, ignored: event.type });
  }
}
