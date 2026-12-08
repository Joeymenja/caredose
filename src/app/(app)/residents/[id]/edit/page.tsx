import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ResidentFields } from "@/components/resident-fields";
import { saveResident } from "../../actions";

export default async function EditResident({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("manageResidents");
  const r = await db.resident.findUnique({ where: { id: (await params).id } });
  if (!r) notFound();
  return (
    <>
      <PageHeader title={`Edit ${residentName(r)}`} />
      <div className="card p-6">
        <ActionForm action={saveResident} submitLabel="Save changes">
          <ResidentFields r={r} />
        </ActionForm>
      </div>
    </>
  );
}
