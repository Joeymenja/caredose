import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, residentName } from "@/components/ui";
import { IncidentForm } from "./incident-form";

export default async function NewIncident({ searchParams }: { searchParams: Promise<{ resident?: string; type?: string }> }) {
  const user = await requireUser("notes");
  const { resident, type } = await searchParams;
  const home = await getActiveHome(user);
  const residents = await db.resident.findMany({ where: { status: { not: "DISCHARGED" }, homeId: home?.id ?? "__none__" }, include: { orders: { where: { status: { not: "DISCONTINUED" } }, orderBy: { drugName: "asc" } } }, orderBy: { firstName: "asc" } });
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return (
    <>
      <PageHeader eyebrow="Incidents" title="Report an incident" subtitle="Stick to facts. A good report protects the resident and you." />
      <div className="card p-6">
        <IncidentForm local={local} resident={resident} type={type} residents={residents.map((r) => ({ id: r.id, label: `${residentName(r)} (${r.room})`, orders: r.orders.map((o) => ({ id: o.id, label: `${o.drugName.split(" (")[0]} ${o.strength}` })) }))} />
      </div>
    </>
  );
}
