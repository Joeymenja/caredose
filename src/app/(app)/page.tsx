import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPassBoard } from "@/lib/queries";
import { PageHeader, Stat, Avatar, Empty, Tag, residentName } from "@/components/ui";
import { currentShift, fmtDateTime, fmtTime } from "@/lib/schedule";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const board = await getPassBoard();
  const shift = currentShift();
  const notes = await db.shiftNote.findMany({ take: 5, orderBy: { createdAt: "desc" }, include: { user: true, resident: true } });
  const lastCount = await db.shiftCount.findFirst({ orderBy: { createdAt: "desc" }, include: { outgoing: true, incoming: true } });
  const attention = board.rows.filter((r) => r.late > 0 || r.due > 0);

  return (
    <>
      {denied && <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Your role doesn&apos;t have access to that page.</div>}
      <PageHeader
        title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, ${user.name.split(" ")[0]}`}
        subtitle={`${shift.label} shift · ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`}
        actions={<Link href="/pass" className="btn-primary">Start med pass</Link>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Due now" value={board.totals.due} tone="amber" href="/pass" />
        <Stat label="Late" value={board.totals.late} tone="rose" href="/pass" />
        <Stat label="Documented" value={`${board.totals.given}/${board.totals.scheduled}`} tone="brand" />
        <Stat label="PRN follow-ups" value={board.totals.followUps} tone={board.totals.followUps ? "amber" : "slate"} href="/pass" />
        <Stat label="Low stock" value={board.totals.lowStock} tone={board.totals.lowStock ? "rose" : "slate"} href="/inventory" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card p-4 lg:col-span-2">
          <h2 className="mb-3 font-bold">Needs attention</h2>
          {attention.length === 0 && board.followUps.length === 0 ? (
            <Empty>Nothing due right now. Nice work.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {board.followUps.map((f) => (
                <li key={f.id}>
                  <Link href={`/pass/${f.residentId}`} className="flex items-center gap-3 py-2 hover:bg-slate-50">
                    <Avatar photo={f.resident.photo} first={f.resident.firstName} last={f.resident.lastName} color={f.resident.avatarColor} size={36} />
                    <div className="flex-1 text-sm">
                      <div className="font-semibold">{residentName(f.resident)}</div>
                      <div className="text-slate-500">PRN follow-up for {f.order.drugName}, due {fmtTime(f.followUpDueAt!)}</div>
                    </div>
                    <Tag tone="amber">Follow up</Tag>
                  </Link>
                </li>
              ))}
              {attention.map((r) => (
                <li key={r.resident.id}>
                  <Link href={`/pass/${r.resident.id}`} className="flex items-center gap-3 py-2 hover:bg-slate-50">
                    <Avatar photo={r.resident.photo} first={r.resident.firstName} last={r.resident.lastName} color={r.resident.avatarColor} size={36} />
                    <div className="flex-1 text-sm">
                      <div className="font-semibold">{residentName(r.resident)}</div>
                      <div className="text-slate-500">Room {r.resident.room} · {r.resident.wing}</div>
                    </div>
                    {r.late > 0 && <Tag tone="rose">{r.late} late</Tag>}
                    {r.due > 0 && <Tag tone="amber">{r.due} due</Tag>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-6">
          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Shift notes</h2>
              <Link href="/notes" className="text-xs font-semibold text-brand-700">All notes</Link>
            </div>
            {notes.length === 0 ? <Empty>No notes yet.</Empty> : (
              <ul className="space-y-3">
                {notes.map((n) => (
                  <li key={n.id} className="text-sm">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {n.priority === "HIGH" && <Tag tone="rose">Important</Tag>}
                      {n.user.initials} · {fmtDateTime(n.createdAt)}
                    </div>
                    {n.resident && <div className="font-semibold">{residentName(n.resident)}</div>}
                    <p className="line-clamp-3 text-slate-700">{n.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card p-4 text-sm">
            <h2 className="mb-2 font-bold">Last narcotic count</h2>
            {lastCount ? (
              <p>
                {fmtDateTime(lastCount.createdAt)} by {lastCount.outgoing.initials} and {lastCount.incoming.initials}.{" "}
                {lastCount.discrepancies ? <span className="font-semibold text-rose-600">{lastCount.discrepancies} discrepancies</span> : <span className="text-emerald-700">All counts matched.</span>}
              </p>
            ) : (
              <p className="text-slate-500">No shift count recorded yet.</p>
            )}
            <Link href="/controlled/count" className="btn-secondary btn-sm mt-3">Do shift count</Link>
          </div>
        </section>
      </div>
    </>
  );
}
