import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, residentName } from "@/components/ui";
import { DocumentUpload } from "@/components/documents";
import { DocList } from "@/components/doc-list";
import { DOC_CATEGORIES, RESIDENT_CHECKLIST } from "@/lib/documents";
import { ArrowLeft, Check, CircleDashed } from "lucide-react";

export default async function ResidentDocuments({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const docs = await db.document.findMany({
    where: { residentId: id },
    select: { id: true, title: true, category: true, mimeType: true, size: true, uploadedAt: true, signedOn: true, expiresAt: true, note: true, archivedAt: true, uploadedBy: { select: { name: true } }, archivedBy: { select: { name: true } } },
    orderBy: { uploadedAt: "desc" },
  });
  const have = new Set(docs.filter((d) => !d.archivedAt).map((d) => d.category));

  return (
    <>
      <Link href={`/residents/${id}`} className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> {residentName(r)}</Link>
      <PageHeader title="Documents" subtitle="Consents, agreements, prescriptions and cards. Every time someone opens one, it's logged." />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm" aria-label="File checklist">
        <span className="text-slate-600">In the file:</span>
        {RESIDENT_CHECKLIST.map((k) => (
          <span key={k} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${have.has(k) ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-900"}`}>
            {have.has(k) ? <Check size={12} /> : <CircleDashed size={12} />} {DOC_CATEGORIES[k]}
          </span>
        ))}
      </div>
      {can(user.role, "notes") && r.status !== "DISCHARGED" && <div className="mb-5"><DocumentUpload residentId={id} /></div>}
      <DocList docs={docs} canArchive={can(user.role, "manageResidents")} empty="Nothing uploaded yet." />
    </>
  );
}
