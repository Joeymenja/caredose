import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { can, ROLE_SHORT, type Role } from "@/lib/roles";
import { PageHeader, Banner } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { ShiftPresets } from "@/components/shift-presets";
import { saveShift, cancelShift } from "./actions";
import { weekStart, ymd } from "@/lib/calendar";
import { addDays, fmtTime } from "@/lib/schedule";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

/**
 * Who's scheduled to work. This is for staffing only: anyone signed in can still
 * pass meds at any time, whether or not they're on the schedule.
 */
export default async function Schedule({ searchParams }: { searchParams: Promise<{ week?: string; add?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const start = weekStart(sp.week ? new Date(`${sp.week}T12:00:00`) : new Date());
  const end = addDays(start, 7);
  const now = new Date();
  const [shifts, staff] = await Promise.all([
    db.staffShift.findMany({ where: { homeId, cancelledAt: null, startsAt: { lt: end }, endsAt: { gt: start } }, include: { user: { select: { id: true, name: true, role: true } } }, orderBy: { startsAt: "asc" } }),
    db.user.findMany({ where: { active: true, role: { not: "VIEWER" }, homes: { some: { homeId } } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
  ]);
  const onNow = await db.staffShift.findMany({ where: { homeId, cancelledAt: null, startsAt: { lte: now }, endsAt: { gt: now } }, include: { user: { select: { name: true } } } });
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const manage = can(user.role, "manageTraining");
  const adding = sp.add !== undefined && manage;
  const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3600000;
  const fmtDay = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" });
  const today = ymd(now);

  return (
    <>
      <PageHeader
        eyebrow={home?.name}
        title="Staff schedule"
        subtitle="Who's working when. Anyone signed in can still pass meds at any time."
        actions={manage && !adding && <Link href={`/schedule?week=${ymd(start)}&add`} className="btn-primary"><Plus size={16} /> Schedule someone</Link>}
      />
      <div className="mb-4">
        <Banner tone={onNow.length ? "brand" : "amber"}>{onNow.length ? <>Working now: <b>{onNow.map((s) => s.user.name).join(", ")}</b></> : "Nobody is on the schedule right now."}</Banner>
      </div>
      {adding && home && (
        <div className="card mb-6 p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-medium">Schedule someone</h2><Link href={`/schedule?week=${ymd(start)}`} className="btn-text btn-sm">Close</Link></div>
          <ActionForm action={saveShift} submitLabel="Add to schedule">
            <input type="hidden" name="homeId" value={home.id} />
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="s-user">Who</label>
                <select id="s-user" name="userId" className="input" required defaultValue="">
                  <option value="" disabled>Choose…</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({ROLE_SHORT[s.role as Role] ?? s.role})</option>)}
                </select>
              </div>
              <div><label className="label" htmlFor="s-date">Day</label><input id="s-date" name="date" type="date" className="input" required defaultValue={today} /></div>
              <div>
                <label className="label" htmlFor="s-rep">Repeat</label>
                <select id="s-rep" name="repeat" className="input" defaultValue="1"><option value="1">Just this day</option><option value="5">5 days in a row</option><option value="7">Every day this week</option><option value="14">Every day for 2 weeks</option></select>
              </div>
            </div>
            <ShiftPresets />
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label className="label" htmlFor="s-start">Starts</label><input id="s-start" name="start" type="time" className="input" required defaultValue="07:00" /></div>
              <div><label className="label" htmlFor="s-end">Ends (earlier than start = overnight)</label><input id="s-end" name="end" type="time" className="input" required defaultValue="19:00" /></div>
              <div><label className="label" htmlFor="s-note">Note</label><input id="s-note" name="note" className="input" placeholder="e.g. Covering for Luis" /></div>
            </div>
          </ActionForm>
        </div>
      )}
      <div className="mb-4 flex items-center gap-2">
        <Link href={`/schedule?week=${ymd(addDays(start, -7))}`} className="btn-secondary btn-sm" aria-label="Previous week"><ChevronLeft size={16} /></Link>
        <Link href="/schedule" className="btn-secondary btn-sm">This week</Link>
        <Link href={`/schedule?week=${ymd(addDays(start, 7))}`} className="btn-secondary btn-sm" aria-label="Next week"><ChevronRight size={16} /></Link>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[56rem] text-sm" data-schedule>
          <thead className="bg-slate-100 text-left text-xs text-slate-600">
            <tr>
              <th className="px-4 py-2 font-medium">Staff</th>
              {days.map((d) => <th key={ymd(d)} className={`px-2 py-2 font-medium ${ymd(d) === today ? "text-brand-800" : ""}`}>{fmtDay(d)}</th>)}
              <th className="px-3 py-2 font-medium">Hours</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {staff.map((s) => {
              const mine = shifts.filter((x) => x.userId === s.id);
              const total = mine.reduce((n, x) => n + hours(x.startsAt, x.endsAt), 0);
              return (
                <tr key={s.id}>
                  <td className="px-4 py-2 align-top"><div className="font-medium">{s.name}</div><div className="text-xs text-slate-500">{ROLE_SHORT[s.role as Role] ?? s.role}</div></td>
                  {days.map((d) => {
                    const cell = mine.filter((x) => ymd(x.startsAt) === ymd(d));
                    return (
                      <td key={ymd(d)} className={`px-2 py-2 align-top ${ymd(d) === today ? "bg-brand-50/50" : ""}`}>
                        {cell.map((x) => (
                          <div key={x.id} className="mb-1 rounded-m3-sm bg-brand-100 px-2 py-1 text-xs text-brand-900" title={x.note}>
                            <div className="font-semibold">{fmtTime(x.startsAt)} to {fmtTime(x.endsAt)}</div>
                            {x.note && <div className="truncate">{x.note}</div>}
                            {manage && <ConfirmAction run={cancelShift.bind(null, x.id)} label="Remove" question="Remove?" />}
                          </div>
                        ))}
                      </td>
                    );
                  })}
                  <td className={`px-3 py-2 align-top font-semibold tabular-nums ${total > 40 ? "text-amber-800" : ""}`}>{total ? `${Math.round(total * 10) / 10}` : ""}{total > 40 && <div className="text-[11px] font-medium">Overtime</div>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
