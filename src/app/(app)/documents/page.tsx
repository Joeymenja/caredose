import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, Tag, Empty, residentName } from "@/components/ui";
import { DOC_CATEGORIES, RESIDENT_CHECKLIST, expiryState } from "@/lib/documents";
import { fmtDate } from "@/lib/schedule";

/** What's expired, expiring, or missing across the house's files. */
export default async function DocumentsOverview() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const soon = new Date(new Date().getTime() + 30 * 86400000);
  const sel = { id: true, title: true, category: true, expiresAt: true, resident: { select: { id: true, firstName: true, lastName: true, preferredName: true } }, staff: { select: { id: true, name: true } } };
  const [expiring, residents] = await Promise.all([
    db.document.findMany({
      where: { archivedAt: null, expiresAt: { lte: soon }, OR: [{ resident: { homeId, status: { not: "DISCHARGED" } } }, ...(can(user.role, "manageUsers") ? [{ staff: { active: true, homes: { some: { homeId } } } }] : [])] },
      select: sel, orderBy: { expiresAt: "asc" },
    }),
    db.resident.findMany({ where: { homeId, status: { not: "DISCHARGED" } }, select: { id: true, firstName: true, lastName: true, preferredName: true, documents: { where: { archivedAt: null }, select: { category: true } } }, orderBy: { lastName: "asc" } }),
  ]);
  const missing = residents.map((r) => ({ r, gaps: RESIDENT_CHECKLIST.filter((k) => !r.documents.some((d) => d.category === k)) })).filter((x) => x.gaps.length);

  return (
    <>
      <PageHeader eyebrow={home?.name} title="Documents" subtitle="Expired or expiring papers, and resident files missing the basics." />
      <h2 className="mb-2 text-lg font-medium">Expired or expiring in 30 days</h2>
      {expiring.length === 0 ? <Empty>Nothing expiring.</Empty> : (
        <ul className="card mb-6 divide-y divide-slate-200/70 p-0">
          {expiring.map((d) => {
            const exp = expiryState(d.expiresAt);
            const href = d.resident ? `/residents/${d.resident.id}/documents` : `/admin/users/${d.staff!.id}/documents`;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <Link href={href} className="font-medium hover:underline">{d.resident ? residentName(d.resident) : `${d.staff!.name} (staff)`}</Link>
                <span>{d.title}</span>
                <Tag>{DOC_CATEGORIES[d.category]}</Tag>
                {exp && <Tag tone={exp.tone}>{exp.text}</Tag>}
                <span className="ml-auto text-slate-600">{fmtDate(d.expiresAt!)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <h2 className="mb-2 mt-6 text-lg font-medium">Resident files missing the basics</h2>
      {missing.length === 0 ? <Empty>Every resident file has a consent, agreement, ID and insurance card.</Empty> : (
        <ul className="card divide-y divide-slate-200/70 p-0">
          {missing.map(({ r, gaps }) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
              <Link href={`/residents/${r.id}/documents`} className="font-medium hover:underline">{residentName(r)}</Link>
              <span className="text-slate-600">needs</span>
              {gaps.map((g) => <Tag key={g} tone="amber">{DOC_CATEGORIES[g]}</Tag>)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
