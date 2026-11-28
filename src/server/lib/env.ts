import { z } from "zod";
import { resolveAppUrl } from "./app-url";

/** Local PGlite server started by `npm run db`. */
export const LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:6543/postgres?sslmode=disable";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).default(LOCAL_DATABASE_URL),
  AUTH_MODE: z.enum(["demo", "clerk"]).default("demo"),
  AUTH_SECRET: z.string().optional(),
  // Demo login lets anyone sign in as anyone: only for a public demo with fake data.
  ALLOW_DEMO_IN_PRODUCTION: z.enum(["true", "false"]).default("false"),
  // Explicit address, or derived from Vercel's system variables (see app-url.ts).
  NEXT_PUBLIC_APP_URL: z.string().default(resolveAppUrl(process.env)),

  // Clerk (AUTH_MODE=clerk). Read by the Clerk SDK itself; listed here to fail early.
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().optional(),
  CLERK_SECRET_KEY: z.string().optional(),
  CLERK_WEBHOOK_SIGNING_SECRET: z.string().optional(),

  // Email scanner. Each piece switches on when its variables are present.
  ANTHROPIC_API_KEY: z.string().optional(),
  SCANNER_MODEL: z.string().default("claude-opus-5-5"),
  /** The assistant's model. */
  ASSISTANT_MODEL: z.string().default("claude-opus-5-5"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().default(`${resolveAppUrl(process.env)}/api/scanner/callback`),
  // Outlook.com and Microsoft 365 mail (an app registered in Microsoft Entra).
  MICROSOFT_CLIENT_ID: z.string().optional(),
  MICROSOFT_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_REDIRECT_URI: z.string().default(`${resolveAppUrl(process.env)}/api/scanner/outlook/callback`),
  /** "Add to Slack" (scope incoming-webhook). Without them, a pasted webhook URL still works. */
  SLACK_CLIENT_ID: z.string().optional(),
  SLACK_CLIENT_SECRET: z.string().optional(),
  SLACK_REDIRECT_URI: z.string().default(`${resolveAppUrl(process.env)}/api/slack/callback`),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, "TOKEN_ENCRYPTION_KEY must be 32 bytes as 64 hex characters")
    .optional(),
  CRON_SECRET: z.string().optional(),

  // Billing (Stripe). Without a key the billing page offers a demo plan switch.
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // Optional: prices are normally found by lookup key (scripts/stripe-setup.mjs).
  STRIPE_STARTER_PRICE_ID: z.string().optional(),
  STRIPE_PRO_PRICE_ID: z.string().optional(),
  STRIPE_STARTER_ANNUAL_PRICE_ID: z.string().optional(),
  STRIPE_PRO_ANNUAL_PRICE_ID: z.string().optional(),

  // Invoice files (Vercel Blob, private). Without it files are kept on the local disk (not on Vercel).
  BLOB_READ_WRITE_TOKEN: z.string().optional(),

  // Alert emails (Resend). Without a key, emails are previewed, not sent.
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("SpendPilot <alerts@spendpilot.app>"),
});

export const env = schema.parse(process.env);

export const clerkEnabled = () => env.AUTH_MODE === "clerk";

/**
 * Demo-only conveniences (switching plans without paying, the sample inbox): never with
 * real accounts, where they would hand out paid plans and fake data.
 */
export const demoMode = () => env.AUTH_MODE === "demo";

/** AUTH_MODE=clerk without its keys would fail on the first request with a vaguer error. */
export function assertClerkConfigured() {
  if (!env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !env.CLERK_SECRET_KEY) {
    throw new Error("AUTH_MODE=clerk needs NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in .env");
  }
}

const DEV_SECRET = "spendpilot-dev-secret-not-for-production";

/**
 * Secret for signing session cookies. Checked at use, not at import, so
 * `next build` works without it; a production server refuses to sign or
 * verify sessions until it is set.
 */
export function authSecret(): string {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  if (env.NODE_ENV === "production") throw new Error("AUTH_SECRET is required in production");
  return DEV_SECRET; // dev-only fallback so the demo runs with no .env file
}

/**
 * Demo auth has no passwords: whoever opens the sign-in page picks a user.
 * A production server refuses it unless explicitly allowed for a demo site.
 */
export function assertDemoAuthAllowed() {
  if (env.AUTH_MODE !== "demo") throw new Error("Demo sign-in is disabled (AUTH_MODE is not demo)");
  if (env.NODE_ENV === "production" && env.ALLOW_DEMO_IN_PRODUCTION !== "true") {
    throw new Error("Demo sign-in is off in production. Set ALLOW_DEMO_IN_PRODUCTION=true only for a demo with fake data.");
  }
}

export const googleOAuthConfigured = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const microsoftOAuthConfigured = () => !!(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET);
export const claudeConfigured = () => !!env.ANTHROPIC_API_KEY;
export const slackOAuthConfigured = () => !!(env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET);
