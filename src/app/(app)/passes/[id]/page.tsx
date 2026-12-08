import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertResidentAccess } from "@/lib/homes";
import { PageHeader, Avatar, residentName, Banner } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { WitnessFields } from "@/components/witness-fields";
import { returnFromPass } from "../actions";
import { dosesBetween, fmtDateTime } from "@/lib/schedule";
import { ArrowLeft } from "lucide-react";

export default async function PassDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const p = await db.leavePass.findUnique({ where: { id }, include: { resident: true, meds: { include: { order: true } }, outBy: true, inBy: true } });
  if (!p) notFound();
  try { await assertResidentAccess(user, p.residentId); } catch { notFound(); }
  const now = p.returnedAt ?? new Date();

  return (
    <>
      <Link href="/passes" className="inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> All passes</Link>
      <div className="mt-3 flex items-center gap-4">
        <Avatar first={p.resident.firstName} last={p.resident.lastName} color={p.resident.avatarColor} photo={p.resident.photo} size={64} />
        <PageHeader eyebrow={p.returnedAt ? "Completed pass" : "Out on pass"} title={residentName(p.resident)} subtitle={`${p.destination} · with ${p.responsibleParty}`} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-4 text-sm"><div className="eyebrow">Left</div><div className="mt-1 font-bold">{fmtDateTime(p.departAt)}</div><div className="text-slate-500">signed out by {p.outBy.name}</div></div>
        <div className="card p-4 text-sm"><div className="eyebrow">Expected back</div><div className="mt-1 font-bold">{fmtDateTime(p.expectedReturn)}</div></div>
        <div className="card p-4 text-sm"><div className="eyebrow">Returned</div><div className="mt-1 font-bold">{p.returnedAt ? fmtDateTime(p.returnedAt) : "Not yet"}</div>{p.inBy && <div className="text-slate-500">checked in by {p.inBy.name}</div>}</div>
      </div>
      {p.note && <p className="mt-4 text-sm text-slate-600"><b>Note:</b> {p.note}</p>}
      {p.returnedAt ? (
        <div className="card mt-6 p-5">
          <h2 className="mb-3 text-lg font-semibold">Medication count</h2>
          <table className="w-full"><thead><tr className="border-b border-slate-200"><th className="th">Medication</th><th className="th">Sent</th><th className="th">Came back</th><th className="th">Used</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{p.meds.map((m) => <tr key={m.id}><td className="td font-bold">{m.order.drugName}</td><td className="td">{m.qtySent}</td><td className="td">{m.qtyReturned}</td><td className="td">{m.qtySent - (m.qtyReturned ?? 0)}</td></tr>)}</tbody>
          </table>
          {p.returnNote && <div className="mt-4"><Banner tone="brand">{p.returnNote}</Banner></div>}
        </div>
      ) : (
        <div className="card mt-6 p-6">
          <h2 className="mb-1 text-lg font-semibold">Check back in</h2>
          <p className="mb-4 text-sm text-slate-600">Count what came back. Any dose time with no record while they were away is filled in as &quot;Away&quot; on the MAR automatically.</p>
          <ActionForm action={returnFromPass} submitLabel="Check in" className="space-y-4">
            <input type="hidden" name="passId" value={p.id} />
            <table className="w-full"><thead><tr className="border-b border-slate-200"><th className="th">Medication</th><th className="th">Sent</th><th className="th">Doses due while away</th><th className="th w-36">Came back</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {p.meds.map((m) => {
                  const expected = m.order.type === "SCHEDULED" ? dosesBetween(m.order, p.departAt, now).length * (m.order.doseUnits || 1) : 0;
                  return (
                    <tr key={m.id}>
                      <td className="td font-bold">{m.order.drugName}</td>
                      <td className="td">{m.qtySent}</td>
                      <td className="td">{m.order.type === "SCHEDULED" ? expected : "as needed"}</td>
                      <td className="td"><input name={`back_${m.id}`} type="number" min={0} max={m.qtySent} step="0.5" defaultValue={Math.max(0, m.qtySent - expected)} className="input py-1.5" required /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div><label className="label">What did the family report?</label><input name="returnNote" className="input" placeholder="e.g. All doses taken on time per mother; no concerns" /></div>
            {p.meds.some((m) => m.order.controlled) && <WitnessFields title="Controlled meds coming back" />}
          </ActionForm>
        </div>
      )}
    </>
  );
}
