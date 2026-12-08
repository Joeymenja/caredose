import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Tag, Empty, residentName } from "@/components/ui";
import { fmtDateTime } from "@/lib/schedule";

export default async function Controlled() {
  await requireUser();
  const orders = await db.medOrder.findMany({
    where: { controlled: true, status: { not: "DISCONTINUED" } },
    include: { resident: true },
    orderBy: [{ resident: { room: "asc" } }, { drugName: "asc" }],
  });
  const counts = await db.shiftCount.findMany({ take: 10, orderBy: { createdAt: "desc" }, include: { outgoing: true, incoming: true } });
  return (
    <>
      <PageHeader
        title="Controlled medications"
        subtitle="Running balances update with every dose, delivery and waste."
        actions={<Link href="/controlled/count" className="btn-primary">Start shift count</Link>}
      />
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Resident</th><th className="th">Medication</th><th className="th">Schedule</th><th className="th">On hand</th><th className="th"></th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="td">{residentName(o.resident)}<div className="text-xs text-slate-500">Room {o.resident.room}</div></td>
                <td className="td font-semibold">{o.drugName} {o.strength}<div className="text-xs font-normal text-slate-500">{o.doseText} · {o.type === "PRN" ? "PRN" : o.frequencyText}</div></td>
                <td className="td"><Tag tone="violet">C-{o.schedule}</Tag></td>
                <td className="td text-lg font-bold">{o.quantityOnHand}</td>
                <td className="td text-right"><Link href={`/controlled/${o.id}`} className="btn-secondary btn-sm">Count sheet</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Recent shift counts</h2>
      {counts.length === 0 ? <Empty>No counts yet.</Empty> : (
        <ul className="card divide-y divide-slate-100">
          {counts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span>{fmtDateTime(c.createdAt)} · {c.outgoing.name} with {c.incoming.name}</span>
              {c.discrepancies ? <Tag tone="rose">{c.discrepancies} discrepancies</Tag> : <Tag tone="brand">All matched</Tag>}
              {c.note && <span className="w-full text-slate-600">{c.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
