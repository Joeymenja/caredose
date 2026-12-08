import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess, homesFor } from "@/lib/homes";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ResidentFields } from "@/components/resident-fields";
import { saveResident } from "../../actions";

export default async function EditResident({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("manageResidents");
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  return (
    <>
      <PageHeader title={`Edit ${residentName(r)}`} />
      <div className="card p-6">
        <ActionForm action={saveResident} submitLabel="Save changes">
          <ResidentFields r={r} homes={(await homesFor(user)).map((h) => ({ id: h.id, name: h.name }))} />
        </ActionForm>
      </div>
    </>
  );
}
