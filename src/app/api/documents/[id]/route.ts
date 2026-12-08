import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { db } from "@/lib/db";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";

/** Opens one stored document. Every view is written to the audit trail. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Signed out" }, { status: 401 });
  const { id } = await params;
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (doc.residentId) {
    try { await assertResidentAccess(user, doc.residentId); } catch { return NextResponse.json({ error: "Not found" }, { status: 404 }); }
  } else if (doc.staffId !== user.id && !can(user.role, "manageUsers")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const download = new URL(req.url).searchParams.has("download");
  await audit(user.id, download ? "DOC_DOWNLOADED" : "DOC_VIEWED", "Document", id, { residentId: doc.residentId, staffId: doc.staffId });
  const name = doc.fileName.replace(/[^\w.\- ]/g, "_");
  return new NextResponse(new Uint8Array(doc.data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Length": String(doc.size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
