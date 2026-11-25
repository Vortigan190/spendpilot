// Shared Sentry privacy settings for server and browser.
// Sentry 11 collects cookies, headers and bodies by default; here those carry
// session cookies, OAuth codes and receipt data, so all of it stays off.
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
} as const;

/** Invite links carry a secret token in the path: strip it before an event leaves. */
export function scrubUrl(url: string | undefined): string | undefined {
  return url?.replace(/\/invite\/[^/?#]+/g, "/invite/[token]");
}
