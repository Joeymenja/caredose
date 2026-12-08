import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Tag, Empty, residentName } from "@/components/ui";
import { INCIDENT_TYPES } from "@/lib/incidents";
import { getActiveHome } from "@/lib/homes";
import { Plus } from "lucide-react";
import { addDays, fmtDateTime } from "@/lib/schedule";

export default async function Incidents({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser();
  const { show } = await searchParams;
  const closed = show === "closed";
  const home = await getActiveHome(user);
  const scope = { resident: { homeId: home?.id ?? "__none__" } };
  const list = await db.incident.findMany({ where: { status: closed ? "CLOSED" : "OPEN", ...scope }, include: { resident: true, user: true }, orderBy: { occurredAt: "desc" } });
  const last90 = await db.incident.groupBy({ by: ["type"], where: { occurredAt: { gte: addDays(new Date(), -90) }, ...scope }, _count: true });
  const falls = await db.incident.groupBy({ by: ["residentId"], where: { type: "FALL", occurredAt: { gte: addDays(new Date(), -90) }, ...scope }, _count: true });
  const repeat = falls.filter((f) => f._count >= 2).length;
  return (
    <>
      <PageHeader eyebrow={home?.name} title="Incidents" subtitle="Behavior events, AWOLs, medication errors, falls and everything else a surveyor will ask about." actions={can(user.role, "notes") && <><Link href="/incidents/new?type=MED_ERROR" className="btn-secondary">Med error</Link><Link href="/incidents/new" className="btn-primary"><Plus size={16} /> Report incident</Link></>} />
      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <span className="font-semibold text-slate-600">Last 90 days:</span>
        {last90.length === 0 ? <span className="text-slate-500">none</span> : last90.map((g) => <Tag key={g.type}>{INCIDENT_TYPES[g.type]}: {g._count}</Tag>)}
        {repeat > 0 && <Tag tone="rose">{repeat} resident{repeat > 1 ? "s" : ""} with 2+ falls</Tag>}
      </div>
      <div className="mb-4 flex gap-2">
        <Link href="/incidents" className={!closed ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Open</Link>
        <Link href="/incidents?show=closed" className={closed ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Closed</Link>
      </div>
      {list.length === 0 ? <Empty>No {closed ? "closed" : "open"} incident reports.</Empty> : (
        <ul className="space-y-2">
          {list.map((i) => (
            <li key={i.id}>
              <Link href={`/incidents/${i.id}`} className="card flex flex-wrap items-center gap-3 p-4 transition hover:shadow-lift">
                <Tag tone={["SELF_HARM", "ELOPEMENT", "EMERGENCY", "MED_ERROR"].includes(i.type) ? "rose" : "amber"}>{INCIDENT_TYPES[i.type]}</Tag>
                <span className="font-semibold">{residentName(i.resident)}</span>
                <span className="text-sm text-slate-500">{fmtDateTime(i.occurredAt)} · {i.location}</span>
                <span className="ml-auto text-xs text-slate-500">
                  {!i.physicianNotified && !i.prescriberNotified && <Tag tone="rose">Prescriber not notified</Tag>} {!i.familyNotified && <Tag tone="amber">Family not notified</Tag>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
