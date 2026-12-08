import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { OrderFields } from "@/components/order-fields";
import { saveOrder } from "../../../actions";

export default async function NewOrder({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("manageOrders");
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  return (
    <>
      <PageHeader title="New medication order" subtitle={`${residentName(r)} · Allergies: ${r.allergies}`} />
      <div className="card p-6">
        <ActionForm action={saveOrder} submitLabel="Save order">
          <OrderFields residentId={r.id} />
        </ActionForm>
      </div>
    </>
  );
}
