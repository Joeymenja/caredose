import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { age } from "@/lib/schedule";
import { Avatar, PageHeader, StatusBadge, residentName, Tag } from "@/components/ui";
import { getActiveHome } from "@/lib/homes";
import { Plus } from "lucide-react";

export default async function Residents({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  const user = await requireUser();
  const { show, q } = await searchParams;
  const discharged = show === "discharged";
  const home = await getActiveHome(user);
  const residents = await db.resident.findMany({
    where: {
      homeId: home?.id ?? "__none__",
      status: discharged ? "DISCHARGED" : { in: ["ACTIVE", "AWAY"] },
      ...(q ? { OR: [{ firstName: { contains: q } }, { lastName: { contains: q } }, { room: { contains: q } }] } : {}),
    },
    orderBy: [{ lastName: "asc" }],
    include: { _count: { select: { orders: { where: { status: "ACTIVE" } } } }, orders: { where: { status: "ACTIVE", highAlert: { not: null } }, select: { highAlert: true } } },
  });
  return (
    <>
      <PageHeader
        eyebrow={home?.name}
        title="Residents"
        subtitle={discharged ? `${residents.length} discharged` : `${residents.length} of ${home?.beds ?? "?"} beds filled`}
        actions={can(user.role, "manageResidents") && <Link href="/residents/new" className="btn-primary"><Plus size={16} /> Admit resident</Link>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href="/residents" className={!discharged ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Current</Link>
        <Link href="/residents?show=discharged" className={discharged ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Discharged</Link>
        <form className="ml-auto">
          {discharged && <input type="hidden" name="show" value="discharged" />}
          <input name="q" defaultValue={q} placeholder="Search name or room" className="input w-56" />
        </form>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr><th className="th">Resident</th><th className="th">Room</th><th className="th">Age</th><th className="th">Allergies</th><th className="th">Legal status</th><th className="th">Prescriber</th><th className="th">Meds</th><th className="th">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {residents.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="td">
                  <Link href={`/residents/${r.id}`} className="flex items-center gap-3 font-bold text-slate-900 hover:underline">
                    <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={32} />
                    {residentName(r)}
                  </Link>
                </td>
                <td className="td">{r.room}</td>
                <td className="td">{age(r.dob)}</td>
                <td className={`td ${r.allergies !== "NKDA" ? "font-semibold text-rose-700" : ""}`}>{r.allergies}</td>
                <td className="td">{r.legalStatus}{r.guardian && <div className="text-xs text-slate-500">Guardian</div>}</td>
                <td className="td text-xs">{r.psychiatrist || r.physician}</td>
                <td className="td">{r._count.orders} {[...new Set(r.orders.map((o) => o.highAlert))].map((h) => <Tag key={h} tone="amber">{h === "MAT" ? "MAT" : h!.charAt(0) + h!.slice(1).toLowerCase()}</Tag>)}</td>
                <td className="td"><StatusBadge status={r.status} label={r.status === "AWAY" ? (r.awayReason?.startsWith("Home pass") ? "On pass" : "Away") : r.status === "ACTIVE" ? "In house" : undefined} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
