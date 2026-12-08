import { canManageOrders } from "@/lib/roles";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { OrderFields } from "@/components/order-fields";
import { saveOrder } from "../../../actions";

export default async function NewOrder({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ admission?: string; added?: string }> }) {
  const user = await requireUser();
  if (!canManageOrders(user)) notFound();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id }, include: { orders: { where: { status: { not: "DISCONTINUED" } }, select: { drugName: true, strength: true } } } });
  if (!r) notFound();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title={sp.admission ? `Enter ${r.preferredName || r.firstName}'s meds` : "Add a med"} subtitle={`${residentName(r)} · Allergies: ${r.allergies}`} />
      {sp.admission && !sp.added && <div className="mb-4 rounded-m3-md bg-brand-50 p-4 text-sm text-brand-900">Resident added. Now enter each med from their admission med list or pharmacy labels. Leave <b>Add another med after this one</b> ticked until you&apos;re through the list.</div>}
      {sp.added && <div className="mb-4 rounded-m3-md bg-brand-50 p-4 text-sm text-brand-900">Saved. On file now: {r.orders.map((o) => `${o.drugName} ${o.strength}`).join(", ")}. Add the next one, or go back when you&apos;re done.</div>}
      <div className="card p-6">
        <ActionForm action={saveOrder} submitLabel={null}>
          <OrderFields
            residentId={r.id}
            defaultSource={sp.admission ? "ADMISSION" : undefined}
            extraOnReview={<label className="flex items-center gap-2 text-sm"><input type="checkbox" name="another" className="size-4" defaultChecked={!!sp.admission} /> Add another med after this one</label>}
          />
        </ActionForm>
      </div>
    </>
  );
}
