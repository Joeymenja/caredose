import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getShiftCharting, isRequired } from "@/lib/charting";
import { PageHeader, Avatar, Tag, Empty, residentName } from "@/components/ui";

export default async function Charting() {
  await requireUser();
  const { label, items } = await getShiftCharting();
  const residents = await db.resident.findMany({ where: { status: { in: ["ACTIVE", "AWAY"] } }, orderBy: [{ wing: "asc" }, { room: "asc" }] });
  return (
    <>
      <PageHeader title="Care charting" subtitle={`${label} shift · ADLs and care tasks from each resident's care plan`} />
      {items.length === 0 && <Empty>No care plan items for this shift. Do an assessment from a resident&apos;s care plan page to create them.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {residents.map((r) => {
          const mine = items.filter((i) => i.residentId === r.id);
          if (!mine.length) return null;
          const req = mine.filter((i) => isRequired(i.frequency));
          const done = req.filter((i) => i.entries.length > 0).length;
          return (
            <Link key={r.id} href={`/charting/${r.id}`} className={`card flex items-center gap-3 p-4 hover:border-brand-500 ${done < req.length ? "border-l-4 border-l-amber-400" : ""}`}>
              <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={48} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{residentName(r)}</div>
                <div className="text-xs text-slate-500">Room {r.room} · {r.wing}</div>
                <div className="mt-1">{done === req.length ? <Tag tone="brand">All charted</Tag> : <Tag tone="amber">{req.length - done} to chart</Tag>}</div>
              </div>
              <div className="text-right text-lg font-bold">{done}/{req.length}</div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
