import { NextResponse } from "next/server";
import { hasFeature, needsPlan } from "@/lib/plans";
import { canManageSpend } from "@/server/auth/permissions";
import { getCurrentMember } from "@/server/auth/session";
import { MAX_INVOICE_BYTES, safeFileName, sniffInvoiceType } from "@/server/invoices/files";
import { deleteFile, saveFile, storageAvailable } from "@/server/invoices/storage";
import { db } from "@/server/lib/db";
import { serverMsg } from "@/server/lib/server-messages";
import { audit } from "@/server/services/subscriptions";

// The signed contract or the supplier's quote, one file per record (PDF or
// image, up to 4 MB). Multipart: tRPC doesn't carry files. Same checks as
// invoices: real type from the first bytes, clean name, private storage.

export const maxDuration = 60;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** The record the file goes on, and whether this member may attach to it. */
async function target(kind: "contract" | "quote", id: string, member: { id: string; organizationId: string; role: Parameters<typeof canManageSpend>[0] }) {
  const where = { id, organizationId: member.organizationId };
  if (kind === "contract") {
    const c = await db.contract.findFirst({ where, select: { id: true, fileUrl: true } });
    // Contracts: managers.
    return c && { id: c.id, fileUrl: c.fileUrl, allowed: canManageSpend(member.role) };
  }
  const q = await db.quote.findFirst({ where, select: { id: true, fileUrl: true, createdById: true, status: true } });
  // Quotes: managers, or whoever added it while it waits for a decision.
  return (
    q && {
      id: q.id,
      fileUrl: q.fileUrl,
      allowed: canManageSpend(member.role) || (q.createdById === member.id && q.status === "PENDING"),
    }
  );
}

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) return fail(401, await serverMsg("signInFirst"));
  const plan = member.organization.plan;
  if (needsPlan(plan)) return fail(403, await serverMsg("choosePlanFirst"));
  if (!hasFeature(plan, "invoiceStorage")) return fail(403, await serverMsg("filesPro"));
  if (!storageAvailable()) return fail(503, await serverMsg("storageMissing"));

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, await serverMsg("noFile"));
  }
  const kind = form.get("kind");
  const id = form.get("id");
  const file = form.get("file");
  if ((kind !== "contract" && kind !== "quote") || typeof id !== "string") return fail(400, await serverMsg("noFile"));
  if (!(file instanceof File)) return fail(400, await serverMsg("noFile"));
  if (file.size === 0) return fail(400, await serverMsg("emptyFile"));
  if (file.size > MAX_INVOICE_BYTES) return fail(413, await serverMsg("invoiceTooBig"));

  const record = await target(kind, id, member);
  if (!record) return fail(404, await serverMsg(kind === "contract" ? "contractNotFound" : "quoteNotFound"));
  if (!record.allowed) return fail(403, await serverMsg("managersOnly"));

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffInvoiceType(bytes);
  if (!type) return fail(415, await serverMsg("invoiceType"));

  const fileName = safeFileName(file.name, type);
  const stored = await saveFile(member.organizationId, fileName, bytes, type, kind === "contract" ? "contracts" : "quotes");
  const data = {
    fileName,
    fileUrl: stored.ref,
    fileData: stored.data === null ? null : Buffer.from(stored.data),
    fileSize: bytes.byteLength,
    mimeType: type,
  };
  if (kind === "contract") await db.contract.update({ where: { id: record.id }, data });
  else await db.quote.update({ where: { id: record.id }, data });
  // The file it replaces goes.
  if (record.fileUrl && record.fileUrl !== stored.ref) await deleteFile(record.fileUrl).catch(() => {});
  await audit(member.organizationId, member.id, `${kind}.file_attached`, kind, record.id, { fileName });

  return NextResponse.json({ id: record.id, fileName }, { status: 201 });
}
