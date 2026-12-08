import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, Avatar, Empty, Tag, residentName, Section } from "@/components/ui";
import { fmtDateTime } from "@/lib/schedule";
import { Plus } from "lucide-react";

export default async function Passes() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const open = await db.leavePass.findMany({ where: { returnedAt: null, resident: { homeId } }, include: { resident: true, meds: { include: { order: true } }, outBy: true }, orderBy: { expectedReturn: "asc" } });
  const past = await db.leavePass.findMany({ where: { returnedAt: { not: null }, resident: { homeId } }, include: { resident: true, meds: { include: { order: true } }, outBy: true, inBy: true }, orderBy: { returnedAt: "desc" }, take: 20 });
  const now = new Date();

  return (
    <>
      <PageHeader
        eyebrow="Med pass"
        title="Home passes & outings"
        subtitle="Send meds out with family for overnight visits, count them back in, and keep the MAR complete while residents are away."
        actions={<Link href="/passes/new" className="btn-primary"><Plus size={16} /> Start a pass</Link>}
      />
      <div className="space-y-3">
        {open.length === 0 ? <Empty icon="🏠">Everyone is home.</Empty> : open.map((p) => {
          const overdue = p.expectedReturn < now;
          return (
            <Link key={p.id} href={`/passes/${p.id}`} className="card flex flex-wrap items-center gap-4 p-5 transition hover:shadow-lift">
              <Avatar first={p.resident.firstName} last={p.resident.lastName} color={p.resident.avatarColor} photo={p.resident.photo} size={50} />
              <div className="min-w-0 flex-1">
                <div className="text-lg font-extrabold">{residentName(p.resident)}</div>
                <div className="text-sm text-slate-600">{p.destination} · with {p.responsibleParty}</div>
                <div className="mt-1.5 flex flex-wrap gap-1">{p.meds.map((m) => <Tag key={m.id}>{m.order.drugName.split(" (")[0]} ×{m.qtySent}</Tag>)}</div>
              </div>
              <div className="text-right">
                <Tag tone={overdue ? "rose" : "sky"}>{overdue ? "Overdue back" : "Out"}</Tag>
                <div className="mt-1 text-sm font-bold">Back {fmtDateTime(p.expectedReturn)}</div>
                <div className="text-xs text-slate-500">left {fmtDateTime(p.departAt)}</div>
              </div>
            </Link>
          );
        })}
      </div>
      {past.length > 0 && (
        <Section title="Recent passes" className="mt-8">
          <ul className="divide-y divide-slate-100">
            {past.map((p) => (
              <li key={p.id} className="py-3 text-sm">
                <Link href={`/passes/${p.id}`} className="font-bold hover:underline">{p.resident.firstName} {p.resident.lastName}</Link> · {p.destination}
                <div className="text-xs text-slate-500">{fmtDateTime(p.departAt)} → {fmtDateTime(p.returnedAt!)} · out <span className="initials">{p.outBy.initials}</span> in <span className="initials">{p.inBy?.initials}</span></div>
                {p.returnNote && <div className="text-xs text-slate-600">{p.returnNote}</div>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
