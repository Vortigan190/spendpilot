import { NextResponse } from "next/server";
import { getCurrentMember } from "@/server/auth/session";
import { openFile } from "@/server/invoices/storage";
import { db } from "@/server/lib/db";

// A contract's or quote's file. Only members of its workspace get it, never
// through a storage link. Readable on any plan: it's their data.

export async function GET(request: Request, { params }: RouteContext<"/api/documents/[kind]/[id]">) {
  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { kind, id } = await params;
  const select = { fileName: true, fileUrl: true, fileData: true, mimeType: true } as const;
  const where = { id, organizationId: member.organizationId };
  const record =
    kind === "contract"
      ? await db.contract.findFirst({ where, select })
      : kind === "quote"
        ? await db.quote.findFirst({ where, select })
        : null;
  if (!record?.fileUrl || !record.fileName || !record.mimeType) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const stream = await openFile({ fileUrl: record.fileUrl, fileData: record.fileData });
  if (!stream) return NextResponse.json({ error: "The file is missing from storage." }, { status: 410 });

  const download = new URL(request.url).searchParams.has("download");
  return new Response(stream, {
    headers: {
      "Content-Type": record.mimeType, // set at upload from the file's real bytes
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${record.fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
