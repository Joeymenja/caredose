import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getPassBoard, pendingAcks } from "@/lib/queries";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, Avatar, Tag, residentName, Banner, Empty } from "@/components/ui";
import { ProgressRing } from "@/components/progress-ring";
import { fmtTime, PASS_WINDOW_MIN } from "@/lib/schedule";
import { BellRing, Search, RotateCcw } from "lucide-react";

// Traffic-light status so staff can triage the house at a glance.
const LIGHT = {
  red: { key: "red", bar: "bg-rose-600", ring: "#ba1a1a", text: "text-rose-700", word: "Late", legend: "Late or missed" },
  amber: { key: "amber", bar: "bg-amber-500", ring: "#b45309", text: "text-amber-800", word: "Due", legend: "Due now or needs attention" },
  green: { key: "green", bar: "bg-brand-600", ring: "#3b6a55", text: "text-brand-700", word: "Done", legend: "Done for today" },
  later: { key: "later", bar: "bg-slate-200", ring: "#3b6a55", text: "text-slate-500", word: "Later", legend: "" },
  away: { key: "away", bar: "bg-violet-300", ring: "#94a3b8", text: "text-violet-700", word: "Away", legend: "" },
};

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
  rows = [...rows].sort((a, b) => (Number(a.resident.status === "AWAY") - Number(b.resident.status === "AWAY")) || (b.late - a.late) || (b.due - a.due) || ((a.next?.time.getTime() ?? 9e15) - (b.next?.time.getTime() ?? 9e15)));
  const needNow = board.rows.filter((r) => r.due || r.late).length;

  return (
    <>
      <PageHeader
        eyebrow={home?.name ?? "Med pass"}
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
        <Link href="/pass" className={`chip ${!wing && !show ? "chip-on" : ""}`}>Everyone</Link>
        <Link href="/pass?show=now" className={`chip ${show === "now" ? "chip-on" : ""}`}>Needs meds now</Link>
        {wings.length > 1 && wings.map((w) => (
          <Link key={w} href={`/pass?wing=${encodeURIComponent(w)}`} className={`chip ${wing === w ? "chip-on" : ""}`}>{w}</Link>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Color key">
        {[LIGHT.red, LIGHT.amber, LIGHT.green].map((l) => (
          <span key={l.key} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${l.bar}`} /> {l.legend}</span>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div>
          {rows.length === 0 ? (
            <Empty>Nobody needs meds right now.</Empty>
          ) : (
            <ul className="card divide-y divide-slate-200/70 overflow-hidden p-0">
              {rows.map(({ resident: r, due, late, done, total, next }) => {
                const fu = board.followUps.filter((f) => f.residentId === r.id).length;
                const ro = board.reoffers.filter((f) => f.residentId === r.id && f.reofferAt! <= new Date()).length;
                const ack = acks.filter((a) => a.residentId === r.id).length;
                const away = r.status === "AWAY";
                const light = away ? LIGHT.away : late ? LIGHT.red : due || ro || fu || ack ? LIGHT.amber : !next && total > 0 ? LIGHT.green : LIGHT.later;
                return (
                  <li key={r.id}>
                    <Link href={`/pass/${r.id}`} data-resident={r.firstName} data-light={light.key} className={`relative flex min-h-[4.5rem] items-center gap-4 py-3 pl-5 pr-4 hover:bg-slate-100/70 ${away ? "opacity-70" : ""}`}>
                      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${light.bar}`} />
                      <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={48} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-base font-medium text-slate-900">{residentName(r)}</div>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                          {away && <Tag tone="violet">On pass</Tag>}
                          {late > 0 && <Tag tone="rose">{late} late</Tag>}
                          {due > 0 && <Tag tone="amber">{due} due now</Tag>}
                          {ro > 0 && <Tag tone="clay">Offer again</Tag>}
                          {fu > 0 && <Tag tone="clay">PRN check</Tag>}
                          {ack > 0 && <Tag tone="clay">Med changed</Tag>}
                          {r.allergies !== "NKDA" && <Tag tone="rose" title={r.allergies}>Allergy</Tag>}
                          {!late && !due && !away && next && <span className="text-slate-600">Next {fmtTime(next.time)}</span>}
                          {!late && !due && !away && !next && total > 0 && <Tag tone="brand">Done for today</Tag>}
                        </div>
                      </div>
                      <span className="hidden text-xs text-slate-500 sm:block">Room {r.room}{wings.length > 1 ? ` · ${r.wing}` : ""}</span>
                      <span className="flex flex-col items-center gap-1">
                        <ProgressRing done={done} total={total} tone={light.ring} />
                        <span className={`text-[11px] font-semibold ${light.text}`}>{light.word}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <aside className="space-y-3">
          <h2 className="text-base font-medium text-slate-800">For whoever is on</h2>
          {board.reoffers.length === 0 && board.followUps.length === 0 && <div className="card-filled p-4 text-sm text-slate-600">No re-offers or PRN checks waiting.</div>}
          {board.reoffers.map((a) => (
            <Link key={a.id} href={`/pass/${a.residentId}`} className="card-filled block p-4 text-sm hover:bg-slate-200/60">
              <div className="flex items-center gap-1.5 font-medium text-clay-800"><RotateCcw size={15} /> Offer again {a.reofferAt! <= new Date() ? "now" : `at ${fmtTime(a.reofferAt!)}`}</div>
              <div className="mt-0.5 text-slate-800">{residentName(a.resident)}: {a.order.drugName.split(" (")[0]}</div>
              <div className="text-xs text-slate-600">{a.reason} at {fmtTime(a.recordedAt)} ({a.user.initials})</div>
            </Link>
          ))}
          {board.followUps.map((f) => (
            <Link key={f.id} href={`/pass/${f.residentId}`} className="card-filled block p-4 text-sm hover:bg-slate-200/60">
              <div className="flex items-center gap-1.5 font-medium text-clay-800"><BellRing size={15} /> Did the PRN help?</div>
              <div className="mt-0.5 text-slate-800">{residentName(f.resident)}: {f.order.drugName.split(" (")[0]}</div>
              <div className="text-xs text-slate-600">Given {fmtTime(f.recordedAt)} · check was due {fmtTime(f.followUpDueAt!)}</div>
            </Link>
          ))}
        </aside>
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500"><Search size={12} /> Tip: residents with doses late or due float to the top.</p>
    </>
  );
}
