"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

const COPY = {
  en: {
    title: "Something broke · SpendPilot",
    heading: "Something broke on our side",
    body: "Your data is safe. Try again in a moment.",
    retry: "Try again",
  },
  it: {
    title: "Qualcosa si è rotto · SpendPilot",
    heading: "Qualcosa si è rotto da parte nostra",
    body: "I tuoi dati sono al sicuro. Riprova tra un attimo.",
    retry: "Riprova",
  },
} as const;

/** No intl provider here: read the language cookie, else the browser language. */
function pickLocale(): keyof typeof COPY {
  if (typeof document === "undefined") return "it";
  const cookie = document.cookie.match(/(?:^|; )sp_locale=(it|en)/)?.[1];
  if (cookie === "it" || cookie === "en") return cookie;
  return navigator.language.toLowerCase().startsWith("it") ? "it" : "en";
}

// Replaces the root layout when it fails, so no app CSS: inline styles only.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  const locale = pickLocale();
  const c = COPY[locale];

  return (
    <html lang={locale}>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#f6f7f8",
          color: "#0b1f3a",
        }}
      >
        <title>{c.title}</title>
        <div style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>{c.heading}</h1>
          <p style={{ color: "#4a5565", margin: "0 0 20px" }}>{c.body}</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              background: "#0b1f3a",
              color: "#fff",
              border: 0,
              borderRadius: 8,
              padding: "10px 16px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {c.retry}
          </button>
        </div>
      </body>
    </html>
  );
}
