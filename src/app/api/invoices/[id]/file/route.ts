import { NextResponse } from "next/server";
import { getCurrentMember } from "@/server/auth/session";
import { openFile } from "@/server/invoices/storage";
import { db } from "@/server/lib/db";

// Downloads go through here, never through a storage link: only members of
// the invoice's workspace get the file. Readable on any plan: it's their data.

export async function GET(request: Request, { params }: RouteContext<"/api/invoices/[id]/file">) {
  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;

  const invoice = await db.invoice.findFirst({
    where: { id, organizationId: member.organizationId },
    select: { fileName: true, fileUrl: true, fileData: true, mimeType: true },
  });
  if (!invoice) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const stream = await openFile(invoice);
  if (!stream) return NextResponse.json({ error: "The file is missing from storage." }, { status: 410 });

  const download = new URL(request.url).searchParams.has("download");
  return new Response(stream, {
    headers: {
      "Content-Type": invoice.mimeType, // set at upload from the file's real bytes
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${invoice.fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
