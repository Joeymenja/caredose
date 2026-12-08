import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can, ROLE_LABELS, type Role } from "@/lib/roles";
import { PageHeader } from "@/components/ui";
import { DocumentUpload } from "@/components/documents";
import { DocList } from "@/components/doc-list";
import { ArrowLeft } from "lucide-react";

/** A staff member's file: CPR and first aid cards, fingerprint clearance, TB test, licenses. */
export default async function StaffDocuments({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (id !== user.id && !can(user.role, "manageUsers")) notFound();
  const staff = await db.user.findUnique({ where: { id } });
  if (!staff) notFound();
  const docs = await db.document.findMany({
    where: { staffId: id },
    select: { id: true, title: true, category: true, mimeType: true, size: true, uploadedAt: true, signedOn: true, expiresAt: true, note: true, archivedAt: true, uploadedBy: { select: { name: true } }, archivedBy: { select: { name: true } } },
    orderBy: { uploadedAt: "desc" },
  });
  const admin = can(user.role, "manageUsers");
  return (
    <>
      <Link href={admin ? "/admin/users" : "/account"} className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> {admin ? "Staff" : "Your account"}</Link>
      <PageHeader title={`${staff.name}'s file`} subtitle={`${ROLE_LABELS[staff.role as Role] ?? staff.role}. CPR and first aid cards, fingerprint clearance card, TB test, licenses.`} />
      <div className="mb-5"><DocumentUpload staffId={id} staffMode /></div>
      <DocList docs={docs} canArchive={admin} empty="No documents in this staff file yet." />
    </>
  );
}
