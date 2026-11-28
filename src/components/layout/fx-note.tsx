import { useLocale, useTranslations } from "next-intl";
import type { FxNote } from "@/lib/fx";

/**
 * Says how other currencies got into a total: converted at the ECB rate of a
 * given day, or left out when no rate was available. Nothing when every row
 * was in the workspace's own currency. Works in server and client components.
 */
export function FxNoteLine({ note, className }: { note: FxNote | undefined; className?: string }) {
  const t = useTranslations("fx");
  const locale = useLocale();
  if (!note || (note.converted === 0 && note.excluded === 0)) return null;
  const date = note.ratesDate
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${note.ratesDate}T12:00:00Z`))
    : "";
  return (
    <p className={className ?? "text-xs text-pretty text-muted-foreground"}>
      {note.converted > 0 && t("converted", { count: note.converted, currency: note.currency, date })}
      {note.converted > 0 && note.excluded > 0 && " "}
      {note.excluded > 0 && t("excluded", { count: note.excluded })}
    </p>
  );
}
