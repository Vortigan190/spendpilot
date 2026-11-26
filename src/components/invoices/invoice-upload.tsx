"use client";

import { useRef, useState } from "react";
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
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [over, setOver] = useState(false);

  async function upload(files: File[]) {
    if (!files.length || busy) return;
    setBusy({ done: 0, total: files.length });
    let ok = 0;
    for (const [i, file] of files.entries()) {
      if (file.size > MAX_MB * 1024 * 1024) {
        toast.error(`${file.name} is too big: invoices up to ${MAX_MB} MB.`);
        continue;
      }
      const body = new FormData();
      body.append("file", file);
      if (subscriptionId) body.append("subscriptionId", subscriptionId);
      try {
        const res = await fetch("/api/invoices", { method: "POST", body });
        const data = (await res.json().catch(() => ({}))) as Partial<UploadResult> & { error?: string };
        if (!res.ok) {
          toast.error(`${file.name}: ${data.error ?? "upload failed."}`);
        } else {
          ok++;
          if (!subscriptionId && data.read) {
            toast.success(
              data.subscriptionId
                ? `${file.name}: read and linked to ${data.vendor ?? "its subscription"}.`
                : `${file.name}: read${data.vendor ? ` (${data.vendor})` : ""}. Pick its subscription below.`,
            );
          }
        }
      } catch {
        toast.error(`${file.name}: upload failed. Check your connection.`);
      }
      setBusy({ done: i + 1, total: files.length });
    }
    setBusy(null);
    if (ok) {
      if (subscriptionId || ok > 1) toast.success(`${ok} invoice${ok === 1 ? "" : "s"} uploaded.`);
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
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card text-center transition-colors",
        compact ? "px-4 py-4" : "px-6 py-10",
        over && "border-primary bg-accent/60",
      )}
    >
      {busy ? (
        <p className="flex items-center gap-2 text-sm" role="status">
          <Loader2 className="size-4 animate-spin" /> Uploading {busy.done + 1 > busy.total ? busy.total : busy.done + 1} of{" "}
          {busy.total}…
        </p>
      ) : (
        <>
          {!compact && (
            <span className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <FileUp className="size-5" />
            </span>
          )}
          <p className="text-sm">
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Choose invoices
            </button>{" "}
            or drop them here
          </p>
          <p className="text-xs text-muted-foreground">PDF, PNG, JPG or WebP, up to {MAX_MB} MB each.</p>
        </>
      )}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        aria-label="Upload invoices"
        onChange={(e) => void upload([...(e.target.files ?? [])])}
      />
    </div>
  );
}
