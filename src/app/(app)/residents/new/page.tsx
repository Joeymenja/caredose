import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ResidentFields } from "@/components/resident-fields";
import { saveResident } from "../actions";

export default async function NewResident() {
  await requireUser("manageResidents");
  return (
    <>
      <PageHeader title="Admit resident" />
      <div className="card p-6">
        <ActionForm action={saveResident} submitLabel="Admit resident">
          <ResidentFields />
        </ActionForm>
      </div>
    </>
  );
}
