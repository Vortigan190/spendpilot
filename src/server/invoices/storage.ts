import "server-only";
import { del, get, put } from "@vercel/blob";

// Where invoice files live. Online: Vercel Blob, as PRIVATE blobs (never a
// public link; every download goes through /api/invoices/[id]/file, which
// checks the workspace). Without Blob (local development, self-hosting): in
// the database row itself — no disk paths to sanitize and nothing left behind
// when an invoice is deleted. Invoice.fileUrl says which: "blob:<pathname>" or "db:".

export const blobConfigured = () => !!process.env.BLOB_READ_WRITE_TOKEN;

/** On Vercel the database is not the place for files, so Blob is required there. */
export const storageAvailable = () => blobConfigured() || !process.env.VERCEL;

const DB_REF = "db:";

export interface StoredFile {
  /** Goes in Invoice.fileUrl. */
  ref: string;
  /** Goes in Invoice.fileData, when the file is kept in the database. */
  data: Uint8Array | null;
}

export async function saveFile(
  orgId: string,
  fileName: string,
  bytes: Uint8Array,
  contentType: string,
  /** Blob folder: invoices, contracts, quotes. */
  folder: "invoices" | "contracts" | "quotes" = "invoices",
): Promise<StoredFile> {
  if (blobConfigured()) {
    const blob = await put(`${folder}/${orgId}/${fileName}`, Buffer.from(bytes), {
      access: "private",
      contentType,
      addRandomSuffix: true,
    });
    return { ref: `blob:${blob.pathname}`, data: null };
  }
  if (!storageAvailable()) throw new Error("File storage isn't connected.");
  return { ref: DB_REF, data: bytes };
}

/** The stored bytes as a stream, or null if the file is gone. */
export async function openFile(invoice: { fileUrl: string; fileData: Uint8Array | null }): Promise<ReadableStream<Uint8Array> | null> {
  if (invoice.fileUrl.startsWith("blob:")) {
    const result = await get(invoice.fileUrl.slice("blob:".length), { access: "private" });
    return result?.stream ?? null;
  }
  if (invoice.fileUrl === DB_REF && invoice.fileData) {
    return new Blob([new Uint8Array(invoice.fileData)]).stream();
  }
  return null;
}

/** Files in the database go with their row; only Blob needs cleaning up. */
export async function deleteFile(ref: string): Promise<void> {
  if (ref.startsWith("blob:")) await del(ref.slice("blob:".length));
}
