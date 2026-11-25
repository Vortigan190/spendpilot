import * as Sentry from "@sentry/nextjs";
import { scrubUrl, SENTRY_DATA_COLLECTION } from "@/lib/sentry-options";

// Server-side error tracking (spec §2.1 "Sentry"). Without SENTRY_DSN nothing is
// initialized and every Sentry call is a no-op.
export async function register() {
  if (!process.env.SENTRY_DSN) return;
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
    beforeSend(event) {
      if (event.request) event.request.url = scrubUrl(event.request.url);
      return event;
    },
  });
}

export const onRequestError = Sentry.captureRequestError;
