"use client";

import { ErrorView } from "@/components/layout/error-view";

// Keeps the sidebar and header when a dashboard page fails.
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} />;
}
