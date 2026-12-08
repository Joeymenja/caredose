import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { residentName, Empty } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { slotsForDay, startOfDay, addDays, fmtTime, fmtDateTime } from "@/lib/schedule";
import { audit } from "@/lib/audit";

/**
 * Downtime MAR: a paper copy of the next 72 hours for the house, to print and keep in the med
 * room. If the internet or CareDose is down, staff document on this sheet and enter it in
 * CareDose afterwards (late entries need a note, e.g. "From downtime sheet, given 8:05 AM").
 * Print it every day; an old copy can miss order changes.
 */
export default async function DowntimeMar() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  if (!home) return <Empty>Pick a house first.</Empty>;
  const now = new Date();
  const days = [0, 1, 2, 3].map((d) => addDays(startOfDay(now), d));
  const end = new Date(now.getTime() + 72 * 3600000);
  const residents = await db.resident.findMany({
    where: { homeId: home.id, status: { not: "DISCHARGED" } },
    include: { orders: { where: { status: { in: ["ACTIVE", "ON_HOLD"] }, type: { in: ["SCHEDULED", "PRN"] } }, orderBy: [{ type: "desc" }, { drugName: "asc" }] } },
    orderBy: [{ lastName: "asc" }],
  });
  await audit(user.id, "DOWNTIME_MAR_PRINTED", "Home", home.id);

  return (
    <div className="downtime">
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-3xl">Downtime MAR</h1>
          <p className="text-sm text-slate-600">The next 72 hours for {home.name}, to keep in the med room in case the internet goes down. Print a fresh copy every day.</p>
        </div>
        <PrintButton />
      </div>
      <div className="mb-4 text-xs text-slate-700">
        <b>{home.name}</b> · Printed {fmtDateTime(now)} by {user.name} · Covers until {fmtDateTime(end)}. <b>If you use this sheet:</b> write your initials and the time in the box, circle it and write a reason on the back if not taken. Enter everything in CareDose as soon as it&apos;s back up, with the note &quot;From downtime sheet, given at (time)&quot;.
      </div>
      {residents.map((r) => {
        const sched = r.orders.filter((o) => o.type === "SCHEDULED");
        const prn = r.orders.filter((o) => o.type === "PRN");
        return (
          <section key={r.id} className="mb-6 break-inside-avoid-page border-t-2 border-slate-900 pt-2 print:break-after-page">
            <div className="flex flex-wrap items-baseline gap-x-4 text-sm">
              <b className="text-base">{residentName(r)}</b>
              <span>DOB {r.dob.toLocaleDateString("en-US")}</span>
              <span>Room {r.room}</span>
              <span>Allergies: <b className={r.allergies === "NKDA" ? "" : "text-rose-700"}>{r.allergies}</b></span>
              {r.status === "AWAY" && <span className="font-medium">Away: {r.awayReason}</span>}
            </div>
            {r.passNotes && <div className="text-xs text-slate-700">How they take meds: {r.passNotes}</div>}
            <table className="mt-2 w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="border border-slate-400 p-1 text-left">Medication</th>
                  {days.map((d) => <th key={d.toISOString()} className="border border-slate-400 p-1 text-left">{d.toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" })}</th>)}
                </tr>
              </thead>
              <tbody>
                {sched.map((o) => (
                  <tr key={o.id}>
                    <td className="w-[34%] border border-slate-400 p-1 align-top">
                      <b>{o.drugName} {o.strength}</b> · {o.doseText} · {o.route}
                      <div className="text-slate-600">{o.frequencyText}{o.appearance ? ` · ${o.appearance}` : ""}{o.status === "ON_HOLD" ? " · ON HOLD" : ""}</div>
                      {o.instructions && <div className="text-slate-600">{o.instructions}</div>}
                    </td>
                    {days.map((d) => {
                      const slots = slotsForDay(o, d).filter((t) => t >= new Date(now.getTime() - 3600000) && t <= end);
                      return (
                        <td key={d.toISOString()} className="border border-slate-400 p-1 align-top">
                          {slots.map((t) => <div key={t.toISOString()} className="mb-1 flex items-center gap-1"><span className="w-14">{fmtTime(t)}</span><span className="inline-block h-5 flex-1 border border-slate-500" /></div>)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {prn.map((o) => (
                  <tr key={o.id}>
                    <td className="border border-slate-400 p-1 align-top">
                      <b>{o.drugName} {o.strength}</b> · PRN · {o.doseText}
                      <div className="text-slate-600">{o.frequencyText}{o.prnMaxPerDay ? ` · max ${o.prnMaxPerDay}/24h` : ""} · for {o.indication}</div>
                    </td>
                    <td colSpan={4} className="border border-slate-400 p-1 align-top text-slate-500">Time / initials / reason / did it help (time checked): ______________________________________________</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
