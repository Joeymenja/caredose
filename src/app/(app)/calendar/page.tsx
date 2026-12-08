import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { can } from "@/lib/roles";
import { PageHeader, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/confirm-action";
import { saveEvent, cancelEvent } from "./actions";
import { EVENT_KINDS, EVENT_TONE, weekStart, ymd } from "@/lib/calendar";
import { addDays, fmtTime } from "@/lib/schedule";
import { ChevronLeft, ChevronRight, MapPin, Car, Plus } from "lucide-react";

/** House calendar: appointments, groups, activities and outings for the week. */
export default async function Calendar({ searchParams }: { searchParams: Promise<{ week?: string; add?: string; resident?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const home = await getActiveHome(user);
  const start = weekStart(sp.week ? new Date(`${sp.week}T12:00:00`) : new Date());
  const end = addDays(start, 7);
  const [events, residents] = await Promise.all([
    db.calendarEvent.findMany({ where: { homeId: home?.id ?? "__none__", cancelledAt: null, startsAt: { gte: start, lt: end } }, include: { resident: true, createdBy: { select: { name: true } } }, orderBy: { startsAt: "asc" } }),
    db.resident.findMany({ where: { homeId: home?.id ?? "__none__", status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } }),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const today = ymd(new Date());
  const canAdd = can(user.role, "notes");
  const adding = sp.add !== undefined;
  const fmtDay = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

  return (
    <>
      <PageHeader
        eyebrow={home?.name}
        title="Calendar"
        subtitle="Appointments, groups, activities and outings. Appointments show on the resident's med pass that day."
        actions={canAdd && !adding && <Link href={`/calendar?week=${ymd(start)}&add`} className="btn-primary"><Plus size={16} /> Add to calendar</Link>}
      />
      {adding && home && (
        <div className="card mb-6 p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-medium">Add to calendar</h2><Link href={`/calendar?week=${ymd(start)}`} className="btn-text btn-sm">Close</Link></div>
          <ActionForm action={saveEvent} submitLabel="Add">
            <input type="hidden" name="homeId" value={home.id} />
            <div className="flex flex-wrap gap-2">
              {Object.entries(EVENT_KINDS).map(([k, label]) => (
                <label key={k} className="chip cursor-pointer has-[:checked]:chip-on"><input type="radio" name="kind" value={k} defaultChecked={k === (sp.resident ? "APPOINTMENT" : "ACTIVITY")} className="sr-only" /> {label}</label>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label" htmlFor="e-title">What</label><input id="e-title" name="title" className="input" required placeholder="e.g. Psychiatry follow-up, Art group, Grocery trip" /></div>
              <div>
                <label className="label" htmlFor="e-res">Who it&apos;s for (needed for appointments)</label>
                <select id="e-res" name="residentId" className="input" defaultValue={sp.resident ?? ""}>
                  <option value="">Whole house</option>
                  {residents.map((r) => <option key={r.id} value={r.id}>{residentName(r)}</option>)}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label className="label" htmlFor="e-date">Day</label><input id="e-date" name="date" type="date" className="input" required defaultValue={today} /></div>
              <div><label className="label" htmlFor="e-start">Starts</label><input id="e-start" name="start" type="time" className="input" required /></div>
              <div><label className="label" htmlFor="e-end">Ends (optional)</label><input id="e-end" name="end" type="time" className="input" /></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label className="label" htmlFor="e-loc">Where</label><input id="e-loc" name="location" className="input" placeholder="e.g. Valleywise clinic" /></div>
              <div><label className="label" htmlFor="e-tr">Transport</label><input id="e-tr" name="transport" className="input" placeholder="e.g. Van, Marcus drives" /></div>
              <div><label className="label" htmlFor="e-notes">Notes</label><input id="e-notes" name="notes" className="input" placeholder="e.g. Bring med list and insurance card" /></div>
            </div>
          </ActionForm>
        </div>
      )}
      <div className="mb-4 flex items-center gap-2">
        <Link href={`/calendar?week=${ymd(addDays(start, -7))}`} className="btn-secondary btn-sm" aria-label="Previous week"><ChevronLeft size={16} /></Link>
        <Link href="/calendar" className="btn-secondary btn-sm">This week</Link>
        <Link href={`/calendar?week=${ymd(addDays(start, 7))}`} className="btn-secondary btn-sm" aria-label="Next week"><ChevronRight size={16} /></Link>
        <span className="ml-2 text-sm text-slate-700">{fmtDay(start)} to {fmtDay(addDays(start, 6))}</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7" data-calendar>
        {days.map((d) => {
          const list = events.filter((e) => ymd(e.startsAt) === ymd(d));
          const isToday = ymd(d) === today;
          return (
            <section key={ymd(d)} className={`rounded-m3-lg p-3 ${isToday ? "bg-brand-50 ring-2 ring-brand-300" : "bg-slate-100"}`}>
              <h2 className={`mb-2 text-sm font-semibold ${isToday ? "text-brand-800" : "text-slate-700"}`}>{isToday ? "Today, " : ""}{fmtDay(d)}</h2>
              {list.length === 0 && <p className="text-xs text-slate-500">Nothing planned</p>}
              <ul className="space-y-2">
                {list.map((e) => (
                  <li key={e.id} className="rounded-m3-md bg-paper p-2.5 text-sm shadow-sm" data-event={e.kind}>
                    <div className="flex items-center gap-1.5 text-xs text-slate-600"><b className="text-slate-900">{fmtTime(e.startsAt)}</b>{e.endsAt && <>to {fmtTime(e.endsAt)}</>}</div>
                    <div className="font-medium">{e.title}</div>
                    <div className="mt-1 flex flex-wrap gap-1"><Tag tone={EVENT_TONE[e.kind]}>{EVENT_KINDS[e.kind]}</Tag>{e.resident && <Tag tone="slate">{residentName(e.resident)}</Tag>}</div>
                    {e.location && <div className="mt-1 flex items-center gap-1 text-xs text-slate-600"><MapPin size={12} /> {e.location}</div>}
                    {e.transport && <div className="flex items-center gap-1 text-xs text-slate-600"><Car size={12} /> {e.transport}</div>}
                    {e.notes && <div className="mt-1 text-xs text-slate-700">{e.notes}</div>}
                    {canAdd && <div className="mt-1.5"><ConfirmAction run={cancelEvent.bind(null, e.id)} label="Cancel" question="Cancel this?" /></div>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
