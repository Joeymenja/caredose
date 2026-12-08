import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { age } from "@/lib/schedule";
import { Avatar, PageHeader, StatusBadge, residentName } from "@/components/ui";

export default async function Residents({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  const user = await requireUser();
  const { show, q } = await searchParams;
  const discharged = show === "discharged";
  const residents = await db.resident.findMany({
    where: {
      status: discharged ? "DISCHARGED" : { in: ["ACTIVE", "AWAY"] },
      ...(q ? { OR: [{ firstName: { contains: q } }, { lastName: { contains: q } }, { room: { contains: q } }] } : {}),
    },
    orderBy: [{ lastName: "asc" }],
    include: { _count: { select: { orders: { where: { status: "ACTIVE" } } } } },
  });
  return (
    <>
      <PageHeader
        title="Residents"
        subtitle={`${residents.length} ${discharged ? "discharged" : "current"}`}
        actions={can(user.role, "manageResidents") && <Link href="/residents/new" className="btn-primary">Admit resident</Link>}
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
            <tr><th className="th">Resident</th><th className="th">Room</th><th className="th">Age</th><th className="th">Allergies</th><th className="th">Code</th><th className="th">Active orders</th><th className="th">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {residents.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="td">
                  <Link href={`/residents/${r.id}`} className="flex items-center gap-3 font-semibold text-brand-900 hover:underline">
                    <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={32} />
                    {residentName(r)}
                  </Link>
                </td>
                <td className="td">{r.room}<div className="text-xs text-slate-500">{r.wing}</div></td>
                <td className="td">{age(r.dob)}</td>
                <td className={`td ${r.allergies !== "NKDA" ? "font-semibold text-rose-700" : ""}`}>{r.allergies}</td>
                <td className="td">{r.codeStatus}</td>
                <td className="td">{r._count.orders}</td>
                <td className="td"><StatusBadge status={r.status} label={r.status === "AWAY" ? "Away" : undefined} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
