"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const MAX_MB = 4;
const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";

interface UploadResult {
  id: string;
  subscriptionId: string | null;
  read: boolean;
  vendor: string | null;
  /** Another invoice with the same supplier, date and total. */
  lookAlike: string | null;
}

/**
 * Drop or pick invoices (PDF or images, up to 4 MB each). Files go up one at
 * a time to /api/invoices, which checks everything again on the server.
 */
export function InvoiceUpload({
  subscriptionId,
  onUploaded,
  compact,
}: {
  /** Link every upload to this subscription (the subscription's own page). */
  subscriptionId?: string;
  onUploaded: () => void;
  compact?: boolean;
}) {
  const t = useTranslations("invoices");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [over, setOver] = useState(false);

  async function upload(files: File[]) {
    if (!files.length || busy) return;
    setBusy({ done: 0, total: files.length });
    let ok = 0;
    for (const [i, file] of files.entries()) {
      if (file.size > MAX_MB * 1024 * 1024) {
        toast.error(t("tooBig", { name: file.name, mb: MAX_MB }));
        continue;
      }
      const body = new FormData();
      body.append("file", file);
      if (subscriptionId) body.append("subscriptionId", subscriptionId);
      try {
        const res = await fetch("/api/invoices", { method: "POST", body });
        const data = (await res.json().catch(() => ({}))) as Partial<UploadResult> & { error?: string };
        if (!res.ok) {
          toast.error(t("uploadError", { name: file.name, error: data.error ?? "" }));
        } else {
          ok++;
          if (data.lookAlike) toast.warning(t("lookAlike", { name: file.name, other: data.lookAlike }), { duration: 10_000 });
          if (!subscriptionId && data.read) {
            toast.success(
              data.subscriptionId
                ? t("readAndLinked", { name: file.name, vendor: data.vendor ?? "" })
                : t("readPickSubscription", { name: file.name }),
            );
          }
        }
      } catch {
        toast.error(t("uploadFailed", { name: file.name }));
      }
      setBusy({ done: i + 1, total: files.length });
    }
    setBusy(null);
    if (ok) {
      if (subscriptionId || ok > 1) toast.success(t("uploadedCount", { count: ok }));
      onUploaded();
    }
    if (input.current) input.current.value = "";
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void upload([...e.dataTransfer.files]);
      }}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed bg-card text-center transition-colors",
        compact ? "px-4 py-4" : "px-6 py-10",
        over && "border-primary bg-accent/60",
      )}
    >
      {busy ? (
        <p className="flex items-center gap-2 text-sm" role="status">
          <Loader2 className="size-4 animate-spin" />{" "}
          {t("uploadingOf", { done: Math.min(busy.done + 1, busy.total), total: busy.total })}
        </p>
      ) : (
        <>
          {!compact && (
            <span className="flex size-10 items-center justify-center rounded-full border-2 border-line bg-sun text-ink">
              <FileUp className="size-5" />
            </span>
          )}
          <p className="text-sm">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="font-medium text-link underline-offset-4 hover:underline"
            >
              {t("chooseInvoices")}
            </button>{" "}
            {t("orDrop")}
          </p>
          <p className="text-xs text-muted-foreground">{t("fileTypes", { mb: MAX_MB })}</p>
        </>
      )}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        aria-label={t("uploadAria")}
        onChange={(e) => void upload([...(e.target.files ?? [])])}
      />
    </div>
  );
}
