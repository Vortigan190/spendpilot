// Invoice file rules. Pure, so they are unit-tested: what we accept, how a
// stored name is built, and which subscription an invoice belongs to.

/** Vercel caps a function's request body at 4.5 MB; invoices are rarely above 1 MB. */
export const MAX_INVOICE_BYTES = 4 * 1024 * 1024;

export const INVOICE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export type InvoiceType = (typeof INVOICE_TYPES)[number];

const startsWith = (b: Uint8Array, bytes: number[], at = 0) => bytes.every((v, i) => b[at + i] === v);

/**
 * The file's real type, from its first bytes, never from the name or the
 * browser's claim. Anything else (HTML, SVG, executables…) is refused, so a
 * stored file can never run as a page when it is opened.
 */
export function sniffInvoiceType(b: Uint8Array): InvoiceType | null {
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp"; // RIFF….WEBP
  return null;
}

const EXT: Record<InvoiceType, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/**
 * A name that is safe on disk and in a URL: no folders, no odd characters,
 * at most 80 characters, and the extension that matches the real type.
 */
export function safeFileName(original: string, type: InvoiceType): string {
  const base = (original.split(/[\\/]/).pop() ?? "")
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  return `${base || "invoice"}.${EXT[type]}`;
}

/** "Slack Technologies, Inc." → "slack technologies" */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[,.]/g, " ")
    .replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|co|technologies|software|hq|sa|srl|bv|ag)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * The subscription an invoice's vendor most likely belongs to: an exact name
 * (or vendor) match first, then one name containing the other. Null when it
 * is ambiguous or nothing matches; a wrong link is worse than none.
 */
export function matchSubscription<S extends { id: string; name: string; vendor: string | null }>(
  vendor: string | null | undefined,
  subscriptions: S[],
): S | null {
  const v = vendor ? normalize(vendor) : "";
  if (v.length < 2) return null;
  const keys = (s: S) => [s.name, s.vendor].filter((x): x is string => !!x).map(normalize).filter((k) => k.length >= 2);

  const exact = subscriptions.filter((s) => keys(s).includes(v));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;

  const partial = subscriptions.filter((s) => keys(s).some((k) => v.includes(k) || k.includes(v)));
  return partial.length === 1 ? partial[0] : null;
}
