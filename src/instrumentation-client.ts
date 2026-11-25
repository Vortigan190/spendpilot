import * as Sentry from "@sentry/nextjs";
import { scrubUrl, SENTRY_DATA_COLLECTION } from "@/lib/sentry-options";

// Browser-side error tracking. Off unless NEXT_PUBLIC_SENTRY_DSN is set at build time.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    tracesSampleRate: 0.1,
    dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
    beforeSend(event) {
      if (event.request) event.request.url = scrubUrl(event.request.url);
      return event;
    },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
