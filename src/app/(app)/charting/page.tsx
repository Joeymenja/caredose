import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getShiftCharting, isRequired } from "@/lib/charting";
import { PageHeader, Avatar, Tag, Empty, residentName } from "@/components/ui";
import { ProgressRing } from "@/components/progress-ring";
import { getActiveHome } from "@/lib/homes";

export default async function Charting() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const { label, items } = await getShiftCharting(undefined, home?.id);
  const residents = await db.resident.findMany({ where: { status: { in: ["ACTIVE", "AWAY"] }, homeId: home?.id ?? "__none__" }, orderBy: [{ wing: "asc" }, { room: "asc" }] });
  return (
    <>
      <PageHeader eyebrow={`Now: ${label}`} title="Daily charting" subtitle="Care tasks from each resident's service plan for this part of the day. Anyone on the floor can chart; your initials go on what you do." />
      {items.length === 0 && <Empty>Nothing to chart right now. Tasks come from each resident&apos;s care plan.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {residents.map((r) => {
          const mine = items.filter((i) => i.residentId === r.id);
          if (!mine.length) return null;
          const req = mine.filter((i) => isRequired(i.frequency));
          const done = req.filter((i) => i.entries.length > 0).length;
          return (
            <Link key={r.id} href={`/charting/${r.id}`} className="card relative flex items-center gap-3 overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
              {done < req.length && <span className="absolute inset-y-0 left-0 w-1.5 bg-amber-400" />}
              <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={48} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{residentName(r)}</div>
                <div className="text-xs text-slate-500">Room {r.room}</div>
                <div className="mt-1">{done === req.length ? <Tag tone="brand">All charted</Tag> : <Tag tone="amber">{req.length - done} to chart</Tag>}</div>
              </div>
              <ProgressRing done={done} total={req.length} />
            </Link>
          );
        })}
      </div>
    </>
  );
}
