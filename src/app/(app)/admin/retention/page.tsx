import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { homesFor } from "@/lib/homes";
import { PageHeader, residentName, Empty, Tag } from "@/components/ui";
import { retainUntil, RETENTION_YEARS } from "@/lib/retention";
import { fmtDate } from "@/lib/schedule";

/** Discharged residents and how long their records must be kept. Nothing here deletes anything. */
export default async function RetentionPage() {
  const user = await requireUser("manageResidents");
  const homes = await homesFor(user);
  const discharged = await db.resident.findMany({ where: { status: "DISCHARGED", homeId: { in: homes.map((h) => h.id) } }, include: { home: true }, orderBy: { dischargedAt: "desc" } });
  const last = await db.administration.groupBy({ by: ["residentId"], where: { residentId: { in: discharged.map((r) => r.id) } }, _max: { recordedAt: true } });
  const lastBy = new Map(last.map((l) => [l.residentId, l._max.recordedAt]));
  const rows = discharged.map((r) => ({ r, until: retainUntil(r, lastBy.get(r.id) ?? null) }));
  const today = new Date();

  return (
    <>
      <PageHeader
        eyebrow="Records"
        title="Record keeping"
        subtitle={`Arizona law (A.R.S. 12-2297) says to keep a resident's records at least ${RETENTION_YEARS} years after their last day of care, longer if they were a minor. CareDose keeps everything until you decide otherwise; it never deletes a record on its own.`}
      />
      {rows.length === 0 ? <Empty>No discharged residents yet.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead><tr><th className="th">Resident</th><th className="th">House</th><th className="th">Discharged</th><th className="th">Keep until</th><th className="th" /></tr></thead>
            <tbody>
              {rows.map(({ r, until }) => (
                <tr key={r.id}>
                  <td className="td"><Link href={`/residents/${r.id}`} className="font-medium text-brand-800 hover:underline">{residentName(r)}</Link></td>
                  <td className="td">{r.home?.name}</td>
                  <td className="td">{r.dischargedAt ? fmtDate(r.dischargedAt) : "—"}</td>
                  <td className="td">{until ? <>{fmtDate(until)} {until < today && <Tag tone="amber">May be destroyed per policy</Tag>}</> : "—"}</td>
                  <td className="td text-right"><a href={`/api/residents/${r.id}/export`} className="btn-text btn-sm" download>Download</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-sm text-slate-600">Before destroying any record, follow the facility&apos;s records policy (see the draft in the hosting and policies guide), download a final copy if required, and log who approved it.</p>
    </>
  );
}
