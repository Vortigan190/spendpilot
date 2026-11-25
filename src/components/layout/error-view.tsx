"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shared body for error.tsx boundaries: report once, offer a retry. */
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something broke on our side</h1>
      <p className="mt-3 text-muted-foreground">
        Your data is safe. Try again; if it keeps happening, the error has been logged
        {digest && (
          <>
            {" "}
            with reference <code className="num text-foreground">{digest}</code>
          </>
        )}
        .
      </p>
      <Button className="mt-6" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
