import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { residentName } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { MAR_CODES, PASS_WINDOW_MIN, atTime, hhmmLabel, parseTimes } from "@/lib/schedule";

/** Classic paper-style monthly MAR: one row per order and time, one column per day. */
export default async function MarPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string; tar?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const { month: m, tar } = await searchParams;
  const category = tar ? "TREATMENT" : "MED";
  const now = new Date();
  const [y, mo] = (m && /^\d{4}-\d{2}$/.test(m) ? m : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`).split("-").map(Number);
  const first = new Date(y, mo - 1, 1);
  const next = new Date(y, mo, 1);
  const days = Array.from({ length: new Date(y, mo, 0).getDate() }, (_, i) => new Date(y, mo - 1, i + 1));

  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const orders = await db.medOrder.findMany({
    where: { residentId: id, category, startDate: { lt: next }, OR: [{ endDate: null }, { endDate: { gte: first } }] },
    orderBy: [{ type: "desc" }, { drugName: "asc" }, { startDate: "asc" }],
  });
  const admins = await db.administration.findMany({
    where: { residentId: id, voidedAt: null, recordedAt: { gte: new Date(first.getTime() - 86400000), lt: new Date(next.getTime() + 86400000) } },
    include: { user: true },
  });
  const users = new Map<string, string>();
  admins.forEach((a) => users.set(a.user.initials, a.user.name));

  const prevMonth = new Date(y, mo - 2, 1);
  const nextMonth = new Date(y, mo, 1);
  const fmtM = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const cutoff = new Date(now.getTime() - PASS_WINDOW_MIN * 60000);

  function cell(order: (typeof orders)[number], day: Date, hhmm: string) {
    const t = atTime(day, hhmm);
    const inRange = t >= new Date(order.startDate.toDateString()) && (!order.endDate || t <= order.endDate);
    if (!inRange) return { text: "", cls: "bg-slate-200" };
    const a = admins.find((x) => x.orderId === order.id && x.scheduledFor?.getTime() === t.getTime());
    if (a) {
      const code = MAR_CODES[a.status];
      return { text: code ? `${a.user.initials}\n${code}` : a.user.initials, cls: a.status === "GIVEN" ? (a.late ? "text-amber-700" : "") : "text-rose-700 font-bold" };
    }
    if (t < cutoff) return { text: "○", cls: "text-rose-600 font-bold" };
    return { text: "", cls: "" };
  }

  return (
    <div className="text-[11px]">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/residents/${id}`} className="font-semibold text-brand-700">← {residentName(r)}</Link>
        <span className="flex-1" />
        <Link href={`?month=${fmtM(first)}${tar ? "" : "&tar=1"}`} className="btn-secondary btn-sm">{tar ? "Show MAR" : "Show TAR"}</Link>
        <Link href={`?month=${fmtM(prevMonth)}${tar ? "&tar=1" : ""}`} className="btn-secondary btn-sm">← Prev</Link>
        <Link href={`?month=${fmtM(nextMonth)}${tar ? "&tar=1" : ""}`} className="btn-secondary btn-sm">Next →</Link>
        <PrintButton />
      </div>

      <div className="mb-3 flex flex-wrap justify-between gap-4 border-b-2 border-slate-800 pb-2">
        <div>
          <div className="text-lg font-bold">{tar ? "Treatment Administration Record" : "Medication Administration Record"}</div>
          <div className="text-sm">{first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 text-xs">
          <span><b>Resident:</b> {r.lastName}, {r.firstName}</span>
          <span><b>Room:</b> {r.room} ({r.wing})</span>
          <span><b>DOB:</b> {r.dob.toLocaleDateString("en-US")}</span>
          <span><b>Code:</b> {r.codeStatus}</span>
          <span className="col-span-2"><b>Allergies:</b> <span className="font-bold text-rose-700">{r.allergies}</span></span>
          <span className="col-span-2"><b>Physician:</b> {r.physician} {r.physicianPhone}</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="w-56 border border-slate-400 bg-slate-100 p-1 text-left">{tar ? "Treatment / directions" : "Medication / directions"}</th>
              <th className="w-14 border border-slate-400 bg-slate-100 p-1">Time</th>
              {days.map((d) => <th key={d.getDate()} className={`w-6 border border-slate-400 p-0.5 ${d.toDateString() === now.toDateString() ? "bg-brand-100" : "bg-slate-100"}`}>{d.getDate()}</th>)}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const label = (
                <>
                  <div className="font-bold">{o.drugName} {o.strength} {o.controlled && `(C-${o.schedule})`}</div>
                  <div>{o.doseText} {o.route} · {o.frequencyText}</div>
                  <div className="text-slate-600">For: {o.indication}{o.instructions && ` · ${o.instructions}`}</div>
                  <div className="text-slate-500">
                    {o.prescriber} · start {o.startDate.toLocaleDateString("en-US")}
                    {o.status === "DISCONTINUED" && ` · D/C ${o.endDate?.toLocaleDateString("en-US")}`}
                    {o.status === "ON_HOLD" && " · ON HOLD"}
                  </div>
                </>
              );
              if (o.type === "PRN") {
                return (
                  <tr key={o.id}>
                    <td className="border border-slate-400 p-1 align-top">{label}</td>
                    <td className="border border-slate-400 p-1 text-center font-bold">PRN</td>
                    {days.map((d) => {
                      const given = admins.filter((a) => a.orderId === o.id && a.scheduledFor === null && a.status === "GIVEN" && a.recordedAt.toDateString() === d.toDateString());
                      return <td key={d.getDate()} className="whitespace-pre border border-slate-400 p-0.5 text-center align-middle leading-tight">{given.map((g) => g.user.initials).join("\n")}</td>;
                    })}
                  </tr>
                );
              }
              const times = parseTimes(o.times);
              return times.map((t, i) => (
                <tr key={`${o.id}${t}`}>
                  {i === 0 && <td rowSpan={times.length} className="border border-slate-400 p-1 align-top">{label}</td>}
                  <td className="border border-slate-400 p-1 text-center">{hhmmLabel(t)}</td>
                  {days.map((d) => {
                    const c = cell(o, d, t);
                    return <td key={d.getDate()} className={`whitespace-pre border border-slate-400 p-0.5 text-center align-middle leading-tight ${c.cls}`}>{c.text}</td>;
                  })}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1">
        <div><b>Codes:</b> initials = given · R refused · H held · A resident away · U med unavailable · ○ not documented · amber = given late · grey = order not active</div>
      </div>
      <div className="mt-2">
        <b>Signatures:</b>{" "}
        {[...users.entries()].map(([i, n]) => <span key={i} className="mr-4">{i} = {n}</span>)}
      </div>
    </div>
  );
}
