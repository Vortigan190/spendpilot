// The site's public address, used in emails, invite links, Stripe and OAuth
// redirects. Pure, so the Vercel rules are unit-tested.

/** process.env, or a plain object in tests. Reads NEXT_PUBLIC_APP_URL and Vercel's VERCEL_* variables. */
type EnvLike = Readonly<Record<string, string | undefined>>;

const LOCAL = "http://localhost:3000";
const https = (host: string) => `https://${host.replace(/^https?:\/\//, "")}`;

/**
 * An explicit NEXT_PUBLIC_APP_URL always wins (a custom domain). Otherwise, on
 * Vercel: production → the project's production domain (e.g. spendpilot.vercel.app);
 * preview → that branch's stable URL, so links point back to the same preview.
 */
export function resolveAppUrl(e: EnvLike): string {
  const explicit = e.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  if (e.VERCEL_ENV === "production" && e.VERCEL_PROJECT_PRODUCTION_URL) return https(e.VERCEL_PROJECT_PRODUCTION_URL);
  if (e.VERCEL_ENV && e.VERCEL_BRANCH_URL) return https(e.VERCEL_BRANCH_URL);
  if (e.VERCEL_URL) return https(e.VERCEL_URL);
  return LOCAL;
}
