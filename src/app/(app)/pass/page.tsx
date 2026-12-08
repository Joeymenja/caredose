import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getPassBoard } from "@/lib/queries";
import { PageHeader, Avatar, Tag, residentName } from "@/components/ui";
import { currentShift, fmtTime } from "@/lib/schedule";

export default async function PassList({ searchParams }: { searchParams: Promise<{ wing?: string }> }) {
  await requireUser();
  const { wing } = await searchParams;
  const board = await getPassBoard();
  const wings = [...new Set(board.rows.map((r) => r.resident.wing))];
  const rows = board.rows.filter((r) => !wing || r.resident.wing === wing);

  return (
    <>
      <PageHeader
        title="Med pass"
        subtitle={`${currentShift().label} shift · doses count as on time within 60 minutes of the scheduled time`}
      />
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Link href="/pass" className={!wing ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>All wings</Link>
        {wings.map((w) => (
          <Link key={w} href={`/pass?wing=${encodeURIComponent(w)}`} className={wing === w ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{w}</Link>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ resident: r, due, late, done, total, next }) => {
          const fu = board.followUps.filter((f) => f.residentId === r.id).length;
          return (
            <Link
              key={r.id}
              href={`/pass/${r.id}`}
              className={`card flex items-center gap-3 p-4 transition hover:border-brand-500 ${late ? "border-l-4 border-l-rose-500" : due ? "border-l-4 border-l-amber-400" : ""}`}
            >
              <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={52} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{residentName(r)}</div>
                <div className="text-xs text-slate-500">Room {r.room} · {r.wing}</div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {r.status === "AWAY" && <Tag tone="violet">Away</Tag>}
                  {r.allergies !== "NKDA" && <Tag tone="rose">Allergies</Tag>}
                  {late > 0 && <Tag tone="rose">{late} late</Tag>}
                  {due > 0 && <Tag tone="amber">{due} due</Tag>}
                  {fu > 0 && <Tag tone="amber">{fu} follow-up</Tag>}
                  {!late && !due && next && <Tag>Next {fmtTime(next.time)}</Tag>}
                </div>
              </div>
              <div className="text-right text-xs text-slate-500">
                <div className="text-lg font-bold text-slate-800">{done}/{total}</div>
                today
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
