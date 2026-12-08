import { requireUser } from "@/lib/auth";
import { getActiveHome, homesFor } from "@/lib/homes";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ResidentFields } from "@/components/resident-fields";
import { saveResident } from "../actions";

export default async function NewResident() {
  const user = await requireUser("manageResidents");
  const homes = await homesFor(user);
  const home = await getActiveHome(user);
  return (
    <>
      <PageHeader eyebrow="Residents" title="Admit a resident" subtitle="Start with the basics. Medications, photo and care plan come next." />
      <div className="card p-6">
        <ActionForm action={saveResident} submitLabel="Admit resident">
          <ResidentFields homes={homes.map((h) => ({ id: h.id, name: h.name }))} activeHomeId={home?.id} />
        </ActionForm>
      </div>
    </>
  );
}
