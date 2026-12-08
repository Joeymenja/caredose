import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";
import { addDays, fmtDate, fmtDateTime, hhmmLabel, parseTimes } from "@/lib/schedule";
import type { MedOrder } from "@prisma/client";

/** One-page current medication list: for ER transfers, doctor visits and pharmacy reviews. */
export default async function MedList({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dc?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const { dc } = await searchParams;
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const orders = await db.medOrder.findMany({
    where: { residentId: id, OR: [{ status: { in: ["ACTIVE", "ON_HOLD"] } }, ...(dc ? [{ status: "DISCONTINUED", endDate: { gte: addDays(new Date(), -30) } }] : [])] },
    orderBy: [{ drugName: "asc" }],
  });
  const lastGiven = await db.administration.groupBy({ by: ["orderId"], where: { residentId: id, status: "GIVEN", voidedAt: null }, _max: { recordedAt: true } });
  const last = new Map(lastGiven.map((g) => [g.orderId, g._max.recordedAt]));

  const groups: [string, MedOrder[]][] = [
    ["Scheduled medications", orders.filter((o) => o.status !== "DISCONTINUED" && o.category === "MED" && o.type === "SCHEDULED")],
    ["As-needed (PRN) medications", orders.filter((o) => o.status !== "DISCONTINUED" && o.category === "MED" && o.type === "PRN")],
    ["Treatments", orders.filter((o) => o.status !== "DISCONTINUED" && o.category === "TREATMENT")],
    ["Stopped in the last 30 days", orders.filter((o) => o.status === "DISCONTINUED")],
  ];

  return (
    <div className="text-sm">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link href={`/residents/${id}`} className="font-semibold text-brand-700">← Back to resident</Link>
        <span className="flex-1" />
        <Link href={dc ? "?" : "?dc=1"} className="btn-secondary btn-sm">{dc ? "Hide stopped meds" : "Include meds stopped in last 30 days"}</Link>
        <PrintButton />
      </div>
      <PrintHeader title="Current Medication List" r={r} />
      <div className="mb-4 grid gap-x-8 gap-y-1 sm:grid-cols-2">
        <div><b>Allergies:</b> <span className="font-bold text-rose-700">{r.allergies}</span></div>
        <div><b>Code status:</b> {r.codeStatus}</div>
        <div><b>Physician:</b> {r.physician} {r.physicianPhone}</div>
        <div><b>Pharmacy:</b> {r.pharmacy}</div>
        <div className="sm:col-span-2"><b>Diagnoses:</b> {r.diagnoses || "—"}</div>
      </div>

      {groups.map(([title, list]) =>
        list.length === 0 ? null : (
          <section key={title} className="mb-4 break-inside-avoid">
            <h2 className="mb-1 font-bold">{title} ({list.length})</h2>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100">
                  {[title === "Treatments" ? "Treatment" : "Medication", "Dose / route", "When", "For", "Prescriber", "Started", title === "Treatments" ? "Last done" : "Last given"].map((h) => <th key={h} className="border border-slate-400 p-1 text-left">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {list.map((o) => (
                  <tr key={o.id} className={o.status === "DISCONTINUED" ? "text-slate-500 line-through" : ""}>
                    <td className="border border-slate-400 p-1">
                      <b>{o.drugName} {o.strength}</b>
                      {o.controlled && ` (C-${o.schedule})`}
                      {o.status === "ON_HOLD" && <span className="ml-1 font-bold text-amber-700">ON HOLD{o.statusReason ? `: ${o.statusReason}` : ""}</span>}
                      {o.instructions && <div className="text-slate-600">{o.instructions}</div>}
                    </td>
                    <td className="border border-slate-400 p-1">{o.doseText}, {o.route}</td>
                    <td className="border border-slate-400 p-1">
                      {o.frequencyText}
                      {o.type === "SCHEDULED" && <div className="text-slate-600">{parseTimes(o.times).map(hhmmLabel).join(", ")}</div>}
                      {o.type === "PRN" && o.prnMinHours && <div className="text-slate-600">min {o.prnMinHours}h apart{o.prnMaxPerDay ? `, max ${o.prnMaxPerDay}/day` : ""}</div>}
                    </td>
                    <td className="border border-slate-400 p-1">{o.indication}</td>
                    <td className="border border-slate-400 p-1">{o.prescriber}</td>
                    <td className="border border-slate-400 p-1">{fmtDate(o.startDate)}{o.status === "DISCONTINUED" && o.endDate && <div>Stopped {fmtDate(o.endDate)}</div>}</td>
                    <td className="border border-slate-400 p-1">{last.get(o.id) ? fmtDateTime(last.get(o.id)!) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ),
      )}
      {orders.length === 0 && <p>No current medications.</p>}

      <div className="mt-8 grid grid-cols-2 gap-8 text-xs">
        <div className="border-t border-slate-500 pt-1">Reviewed by (name / title)</div>
        <div className="border-t border-slate-500 pt-1">Date</div>
      </div>
    </div>
  );
}
