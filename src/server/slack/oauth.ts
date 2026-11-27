import "server-only";
import { env } from "@/server/lib/env";
import { isWebhookUrl } from "./messages";

// "Add to Slack" with the incoming-webhook scope: the person picks the channel
// on Slack's own screen, and Slack hands back a webhook for that channel.
// No bot token is kept.

export function slackAuthUrl(state: string): string {
  const url = new URL("https://slack.com/oauth/v2/authorize");
  url.searchParams.set("client_id", env.SLACK_CLIENT_ID ?? "");
  url.searchParams.set("scope", "incoming-webhook");
  url.searchParams.set("redirect_uri", env.SLACK_REDIRECT_URI);
  url.searchParams.set("state", state);
  return url.toString();
}

interface AccessResponse {
  ok: boolean;
  error?: string;
  team?: { name?: string };
  incoming_webhook?: { url?: string; channel?: string; configuration_url?: string };
}

export async function exchangeSlackCode(code: string) {
  const res = await fetch("https://slack.com/api/oauth.v2.access", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.SLACK_CLIENT_ID ?? "",
      client_secret: env.SLACK_CLIENT_SECRET ?? "",
      redirect_uri: env.SLACK_REDIRECT_URI,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json()) as AccessResponse;
  const hook = json.incoming_webhook;
  if (!json.ok || !hook?.url || !isWebhookUrl(hook.url)) throw new Error(json.error ?? "no_webhook");
  return { url: hook.url, channel: hook.channel ?? null, teamName: json.team?.name ?? null, configurationUrl: hook.configuration_url ?? null };
}
