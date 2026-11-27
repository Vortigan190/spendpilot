"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/** Shared body for error.tsx boundaries: report once, offer a retry. */
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  const t = useTranslations("errors");
  const digest = error instanceof Error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("brokeTitle")}</h1>
      <p className="mt-3 text-muted-foreground">
        {digest
          ? t.rich("brokeRef", { ref: () => <code className="font-mono text-[0.9em] text-foreground">{digest}</code> })
          : t("brokeBody")}
      </p>
      <Button className="mt-6" onClick={() => retry()}>
        {t("retry")}
      </Button>
    </div>
  );
}
