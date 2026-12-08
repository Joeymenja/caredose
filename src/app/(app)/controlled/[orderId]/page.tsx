import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { WitnessFields } from "@/components/witness-fields";
import { stockEvent } from "../../inventory/actions";
import { fmtDateTime } from "@/lib/schedule";

export default async function CountSheet({ params }: { params: Promise<{ orderId: string }> }) {
  const user = await requireUser();
  const o = await db.medOrder.findUnique({ where: { id: (await params).orderId }, include: { resident: true } });
  if (o) await requireResidentAccess(user, o.residentId);
  if (!o) notFound();
  const events = await db.inventoryEvent.findMany({ where: { orderId: o.id }, include: { user: true, witness: true }, orderBy: { createdAt: "desc" } });
  const canEdit = can(user.role, "inventory");

  return (
    <>
      <Link href={o.controlled ? "/controlled" : "/inventory"} className="text-sm font-semibold text-brand-700">← Back</Link>
      <PageHeader
        title={`${o.drugName} ${o.strength}`}
        subtitle={<>{residentName(o.resident)} · Room {o.resident.room} {o.controlled && <Tag tone="violet">C-{o.schedule}</Tag>}</>}
        actions={<span className="rounded-lg bg-brand-600 px-4 py-2 text-lg font-bold text-white">On hand: {o.quantityOnHand}</span>}
      />
      {canEdit && (
        <div className="no-print mb-6 grid gap-4 md:grid-cols-2">
          <div className="card p-4">
            <h3 className="mb-2 font-bold">Receive delivery</h3>
            <ActionForm action={stockEvent} submitLabel="Add to stock" className="space-y-2">
              <input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="type" value="RECEIVED" />
              <input name="quantity" type="number" step="0.5" min="0.5" className="input" placeholder="Quantity received" required />
              <input name="note" className="input" placeholder="Pharmacy / Rx number (optional)" />
              {o.controlled && <WitnessFields optional />}
            </ActionForm>
          </div>
          <div className="card p-4">
            <h3 className="mb-2 font-bold">Waste, return or correct</h3>
            <ActionForm action={stockEvent} submitLabel="Record" className="space-y-2">
              <input type="hidden" name="orderId" value={o.id} />
              <select name="type" className="input" defaultValue="WASTED">
                <option value="WASTED">Wasted / destroyed</option>
                <option value="RETURNED">Returned to pharmacy</option>
                <option value="ADJUSTED">Count correction</option>
              </select>
              <div className="flex gap-2">
                <input name="quantity" type="number" step="0.5" min="0.5" className="input" placeholder="Quantity" required />
                <select name="direction" className="input w-40" defaultValue="down"><option value="down">Remove</option><option value="up">Add (correction)</option></select>
              </div>
              <input name="note" className="input" placeholder="Reason, e.g. dropped on floor" required />
              {o.controlled && <WitnessFields />}
            </ActionForm>
          </div>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">When</th><th className="th">Event</th><th className="th">Change</th><th className="th">Balance</th><th className="th">By</th><th className="th">Witness</th><th className="th">Note</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {events.map((e) => (
              <tr key={e.id}>
                <td className="td whitespace-nowrap">{fmtDateTime(e.createdAt)}</td>
                <td className="td">{e.type.toLowerCase()}</td>
                <td className={`td font-semibold ${e.quantity < 0 ? "text-rose-700" : "text-emerald-700"}`}>{e.quantity > 0 ? "+" : ""}{e.quantity}</td>
                <td className="td font-bold">{e.balanceAfter}</td>
                <td className="td">{e.user.initials}</td>
                <td className="td">{e.witness?.initials ?? ""}</td>
                <td className="td text-xs text-slate-600">{e.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
