import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { PageHeader } from "@/components/ui";
import { PassForm } from "./pass-form";

export default async function NewPass({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const user = await requireUser("administer");
  const { r } = await searchParams;
  const home = await getActiveHome(user);
  const residents = await db.resident.findMany({
    where: { homeId: home?.id ?? "__none__", status: "ACTIVE" },
    include: { orders: { where: { status: "ACTIVE", type: { in: ["SCHEDULED", "PRN"] }, category: "MED" }, orderBy: { drugName: "asc" } } },
    orderBy: { firstName: "asc" },
  });
  return (
    <>
      <PageHeader eyebrow="Home passes" title="Start a home pass" subtitle="CareDose suggests how many doses to send based on the schedule. Hand the meds over in their pharmacy packaging and review times with the family." />
      <PassForm
        initial={r}
        residents={residents.map((x) => ({
          id: x.id, name: `${x.firstName} ${x.lastName}`, color: x.avatarColor,
          orders: x.orders.map((o) => ({ id: o.id, drug: `${o.drugName.split(" (")[0]} ${o.strength}`, times: o.times, type: o.type, units: o.doseUnits || 1, onHand: o.quantityOnHand, controlled: o.controlled, startDate: o.startDate.toISOString(), endDate: o.endDate?.toISOString() ?? null })),
        }))}
      />
    </>
  );
}
