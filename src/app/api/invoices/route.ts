import { NextResponse } from "next/server";
import { hasFeature, needsPlan, upgradeMessage } from "@/lib/plans";
import { canEdit } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { extractInvoice, type ExtractedInvoice } from "@/server/invoices/extract";
import { MAX_INVOICE_BYTES, matchSubscription, safeFileName, sniffInvoiceType } from "@/server/invoices/files";
import { saveFile, storageAvailable } from "@/server/invoices/storage";
import { db } from "@/server/lib/db";
import { audit } from "@/server/services/subscriptions";

// Invoice upload (spec step 12). Multipart, one file per request: tRPC
// doesn't carry files. Every check happens here, on the server.

export const maxDuration = 60;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) return fail(401, "Sign in first.");
  if (!canEdit(member.role)) return fail(403, "Viewers can't upload invoices.");
  const plan = member.organization.plan;
  if (needsPlan(plan)) return fail(403, "Choose a plan first.");
  if (!hasFeature(plan, "invoiceStorage")) return fail(403, upgradeMessage("invoiceStorage"));
  if (!storageAvailable()) return fail(503, "File storage isn't connected on this server yet.");

  // Refuse big bodies before reading them, when the browser says how big.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_INVOICE_BYTES + 64 * 1024) return fail(413, "That file is too big: invoices up to 4 MB.");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "Send the invoice as a file.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "No file attached.");
  if (file.size === 0) return fail(400, "That file is empty.");
  if (file.size > MAX_INVOICE_BYTES) return fail(413, "That file is too big: invoices up to 4 MB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffInvoiceType(bytes);
  if (!type) return fail(415, "Upload a PDF or an image (PNG, JPG, WebP).");

  // A subscription picked in the form must belong to this workspace.
  const requested = form.get("subscriptionId");
  const subscriptions = await db.saasSubscription.findMany({
    where: { organizationId: member.organizationId, archivedAt: null },
    select: { id: true, name: true, vendor: true },
  });
  let subscriptionId: string | null = null;
  if (typeof requested === "string" && requested) {
    if (!subscriptions.some((s) => s.id === requested)) return fail(400, "That subscription isn't in your workspace.");
    subscriptionId = requested;
  }

  // Optional: Claude reads vendor, date and total. A failure never blocks the upload.
  let extracted: ExtractedInvoice | null = null;
  try {
    extracted = await extractInvoice(bytes, type);
  } catch (err) {
    console.warn("[invoices] extraction failed:", err instanceof Error ? err.message : err);
  }
  subscriptionId ??= matchSubscription(extracted?.vendor, subscriptions)?.id ?? null;

  const fileName = safeFileName(file.name, type);
  const stored = await saveFile(member.organizationId, fileName, bytes, type);
  const invoice = await db.invoice.create({
    data: {
      organizationId: member.organizationId,
      subscriptionId,
      fileName,
      fileUrl: stored.ref,
      fileData: stored.data === null ? null : Buffer.from(stored.data),
      fileSize: bytes.byteLength,
      mimeType: type,
      invoiceDate: extracted?.invoiceDate ?? null,
      amount: extracted?.amount ?? null,
      currency: extracted?.currency ?? null,
      extractedText: extracted?.vendor ?? null,
      source: "upload",
    },
    select: { id: true, subscriptionId: true, fileName: true },
  });
  await audit(member.organizationId, member.id, "invoice.uploaded", "invoice", invoice.id, {
    fileName,
    read: !!extracted,
    linked: !!subscriptionId,
  });

  return NextResponse.json({ ...invoice, read: !!extracted, vendor: extracted?.vendor ?? null }, { status: 201 });
}
