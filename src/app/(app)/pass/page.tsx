import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getPassBoard, pendingAcks } from "@/lib/queries";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, Avatar, Tag, residentName, Banner, Empty } from "@/components/ui";
import { ProgressRing } from "@/components/progress-ring";
import { fmtTime, PASS_WINDOW_MIN } from "@/lib/schedule";
import { BellRing, Search } from "lucide-react";

export default async function PassList({ searchParams }: { searchParams: Promise<{ wing?: string; show?: string }> }) {
  const user = await requireUser();
  const { wing, show } = await searchParams;
  const home = await getActiveHome(user);
  const board = await getPassBoard(home?.id);
  const acks = await pendingAcks(user.id, home?.id);
  const wings = [...new Set(board.rows.map((r) => r.resident.wing))];
  let rows = board.rows.filter((r) => !wing || r.resident.wing === wing);
  if (show === "now") rows = rows.filter((r) => r.due || r.late || board.followUps.some((f) => f.residentId === r.resident.id));
  // Most urgent first: late, then due, then by next dose time.
  rows = [...rows].sort((a, b) => (b.late - a.late) || (b.due - a.due) || ((a.next?.time.getTime() ?? 9e15) - (b.next?.time.getTime() ?? 9e15)));
  const needNow = board.rows.filter((r) => r.due || r.late).length;

  return (
    <>
      <PageHeader
        eyebrow="Med pass"
        title={needNow ? `${needNow} resident${needNow > 1 ? "s" : ""} waiting on meds` : "All caught up"}
        subtitle={`Tap a resident to start. Doses can be signed ${PASS_WINDOW_MIN} minutes before or after their time; after that they're marked late.`}
      />
      {acks.length > 0 && (
        <Link href="/pass/changes" className="mb-5 block">
          <Banner tone="clay">
            <span className="flex items-center gap-2">
              <BellRing size={16} />
              <b>{acks.length} medication change{acks.length > 1 ? "s" : ""} since you last looked.</b> Review before passing so nothing surprises you.
              <span className="ml-auto font-bold underline">Review</span>
            </span>
          </Banner>
        </Link>
      )}
      <div className="no-print mb-5 flex flex-wrap items-center gap-2">
        <Link href="/pass" className={!wing && !show ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Everyone</Link>
        <Link href="/pass?show=now" className={show === "now" ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>Needs meds now</Link>
        {wings.length > 1 && wings.map((w) => (
          <Link key={w} href={`/pass?wing=${encodeURIComponent(w)}`} className={wing === w ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{w}</Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <Empty icon="✨">Nobody needs meds right now.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ resident: r, due, late, done, total, next }) => {
            const fu = board.followUps.filter((f) => f.residentId === r.id).length;
            const ack = acks.filter((a) => a.residentId === r.id).length;
            const away = r.status === "AWAY";
            return (
              <Link
                key={r.id}
                href={`/pass/${r.id}`}
                data-resident={r.firstName}
                className={`card relative flex items-center gap-3.5 overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-lift ${away ? "opacity-70" : ""}`}
              >
                {(late > 0 || due > 0) && <span className={`absolute inset-y-0 left-0 w-1.5 ${late ? "bg-rose-500" : "bg-amber-400"}`} />}
                <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={54} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-extrabold">{residentName(r)}</div>
                  <div className="text-xs text-slate-500">Room {r.room}{wings.length > 1 ? ` · ${r.wing}` : ""}</div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {away && <Tag tone="violet">On pass</Tag>}
                    {late > 0 && <Tag tone="rose">{late} late</Tag>}
                    {due > 0 && <Tag tone="amber">{due} due now</Tag>}
                    {fu > 0 && <Tag tone="clay">PRN check</Tag>}
                    {ack > 0 && <Tag tone="clay">Med changed</Tag>}
                    {r.allergies !== "NKDA" && <Tag tone="rose" title={r.allergies}>Allergy</Tag>}
                    {!late && !due && !away && next && <Tag>Next {fmtTime(next.time)}</Tag>}
                    {!late && !due && !away && !next && total > 0 && <Tag tone="brand">Done for today</Tag>}
                  </div>
                </div>
                <ProgressRing done={done} total={total} tone={late ? "#e11d48" : "#2f7358"} />
              </Link>
            );
          })}
        </div>
      )}
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500"><Search size={12} /> Tip: residents with doses late or due float to the top.</p>
    </>
  );
}
