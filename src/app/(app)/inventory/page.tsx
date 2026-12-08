import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { requestRefill } from "./actions";
import { fmtDate } from "@/lib/schedule";
import { getActiveHome } from "@/lib/homes";

export default async function Inventory() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const orders = await db.medOrder.findMany({
    where: { status: "ACTIVE", type: { not: "INJECTION" }, resident: { status: { not: "DISCHARGED" }, homeId: home?.id ?? "__none__" } },
    include: { resident: true },
    orderBy: [{ resident: { room: "asc" } }, { drugName: "asc" }],
  });
  const low = orders.filter((o) => o.quantityOnHand <= o.refillThreshold);
  const rest = orders.filter((o) => o.quantityOnHand > o.refillThreshold);
  const canEdit = can(user.role, "inventory");

  const Row = ({ o }: { o: (typeof orders)[number] }) => {
    const perDay = o.type === "SCHEDULED" ? o.times.split(",").length * o.doseUnits : 0;
    const daysLeft = perDay ? Math.floor(o.quantityOnHand / perDay) : null;
    return (
      <tr>
        <td className="td">{residentName(o.resident)}<div className="text-xs text-slate-500">Room {o.resident.room}</div></td>
        <td className="td font-semibold">
          <Link href={`/controlled/${o.id}`} className="hover:underline">{o.drugName} {o.strength}</Link>
          {o.controlled && <> <Tag tone="violet">C-{o.schedule}</Tag></>}
        </td>
        <td className={`td text-lg font-bold ${o.quantityOnHand <= o.refillThreshold ? "text-rose-700" : ""}`}>{o.quantityOnHand}</td>
        <td className="td">{daysLeft != null ? `${daysLeft} days` : o.doseUnits === 0 ? "per container" : "PRN"}</td>
        <td className="td">
          {o.refillRequested ? (
            <Tag tone="amber">Requested {fmtDate(o.refillRequested)}</Tag>
          ) : canEdit && o.quantityOnHand <= o.refillThreshold ? (
            <ActionForm action={requestRefill} submitLabel="Mark refill requested" className="[&_button]:btn-sm">
              <input type="hidden" name="orderId" value={o.id} />
            </ActionForm>
          ) : null}
        </td>
        <td className="td text-right"><Link href={`/controlled/${o.id}`} className="btn-secondary btn-sm">Stock log</Link></td>
      </tr>
    );
  };

  const head = <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Resident</th><th className="th">Medication</th><th className="th">On hand</th><th className="th">Supply</th><th className="th">Refill</th><th className="th"></th></tr></thead>;

  return (
    <>
      <PageHeader eyebrow={home?.name} title="Refills & stock" subtitle="Stock goes down by itself with every dose and home pass. Days-left tells you what to reorder before it runs out." />
      <h2 className="mb-2 font-bold text-rose-700">Running low ({low.length})</h2>
      <div className="card mb-8 overflow-x-auto"><table className="w-full">{head}<tbody className="divide-y divide-slate-100">{low.map((o) => <Row key={o.id} o={o} />)}</tbody></table></div>
      <h2 className="mb-2 font-bold">Everything else</h2>
      <div className="card overflow-x-auto"><table className="w-full">{head}<tbody className="divide-y divide-slate-100">{rest.map((o) => <Row key={o.id} o={o} />)}</tbody></table></div>
    </>
  );
}
