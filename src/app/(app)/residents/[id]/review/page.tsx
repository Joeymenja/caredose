import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { canManageOrders } from "@/lib/roles";
import { db } from "@/lib/db";
import { PageHeader, residentName, Empty, StatusBadge } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { recordMedReview } from "../../actions";

const WHY = ["Back from the hospital", "After psychiatrist visit", "Admission", "Monthly med review", "Pharmacy sent a new list"];

/** Go through every med against a new list (hospital discharge papers, new psych orders, pharmacy printout). */
export default async function MedReview({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  if (!canManageOrders(user)) notFound();
  const r = await db.resident.findUnique({ where: { id }, include: { orders: { where: { status: { in: ["ACTIVE", "ON_HOLD"] } }, orderBy: { drugName: "asc" } } } });
  if (!r) notFound();
  return (
    <>
      <Link href={`/residents/${r.id}#meds`} className="text-sm font-medium text-brand-800">← {residentName(r)}</Link>
      <PageHeader title="Review all meds" subtitle="Hold the new med list next to this screen (hospital discharge papers, the psychiatrist's orders, or the pharmacy printout). Go down the list and decide on each med." />
      <div className="card p-6">
        <ActionForm action={recordMedReview} submitLabel="Save review">
          <input type="hidden" name="residentId" value={r.id} />
          <fieldset>
            <legend className="label">Why are you reviewing?</legend>
            <div className="flex flex-wrap gap-2">
              {WHY.map((w, i) => (
                <label key={w} className="chip has-[:checked]:chip-on cursor-pointer"><input type="radio" name="why" value={w} className="sr-only" defaultChecked={i === 0} required /> {w}</label>
              ))}
            </div>
          </fieldset>
          {r.orders.length === 0 ? <Empty>No current meds.</Empty> : (
            <ul className="divide-y divide-slate-200/70 rounded-m3-md bg-slate-50">
              {r.orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="font-medium text-slate-900">{o.drugName} {o.strength} {o.status === "ON_HOLD" && <StatusBadge status="ON_HOLD" />}</div>
                    <div className="text-slate-600">{o.doseText} · {o.route} · {o.frequencyText}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Decision for ${o.drugName}`}>
                    <label className="chip has-[:checked]:chip-on cursor-pointer"><input type="radio" name={`d_${o.id}`} value="KEEP" className="sr-only" required /> Same, keep it</label>
                    <label className="chip has-[:checked]:chip-on cursor-pointer"><input type="radio" name={`d_${o.id}`} value="HOLD" className="sr-only" /> Hold</label>
                    <label className="chip has-[:checked]:chip-on cursor-pointer"><input type="radio" name={`d_${o.id}`} value="STOP" className="sr-only" /> Not on new list, stop</label>
                    <Link href={`/residents/${r.id}/orders/${o.id}?change=1`} className="btn-text btn-sm">Dose changed?</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div>
            <label className="label" htmlFor="note">Anything else (optional)</label>
            <textarea id="note" name="note" className="input" rows={2} placeholder="e.g. Hospital started a new antibiotic, added below" />
          </div>
          <p className="text-sm text-slate-600">New meds on the list? Save this review, then use <b>Add a med</b> for each one. Every change asks staff to read it before the next pass.</p>
        </ActionForm>
      </div>
    </>
  );
}
