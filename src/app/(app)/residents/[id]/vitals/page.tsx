import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Empty, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { Sparkline } from "@/components/sparkline";
import { recordVitals } from "../../actions";
import { addDays, fmtDateTime } from "@/lib/schedule";

export default async function VitalsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const rows = await db.vitalSign.findMany({ where: { residentId: id, takenAt: { gte: addDays(new Date(), -90) } }, include: { user: true }, orderBy: { takenAt: "desc" } });
  const series = (k: "bpSys" | "pulse" | "bg" | "weight" | "spo2" | "temp") =>
    rows.filter((x) => x[k] != null).slice(0, 30).reverse().map((x) => ({ t: x.takenAt, v: x[k] as number }));

  return (
    <>
      <Link href={`/residents/${id}`} className="text-sm font-semibold text-brand-700">← {residentName(r)}</Link>
      <PageHeader title="Vitals and weight" subtitle="Includes vitals taken during med pass. Last 90 days." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Sparkline label="Systolic BP" unit="mmHg" points={series("bpSys")} low={90} high={140} />
        <Sparkline label="Pulse" unit="bpm" points={series("pulse")} low={60} high={100} />
        <Sparkline label="Blood sugar" unit="mg/dL" points={series("bg")} low={70} high={180} />
        <Sparkline label="Weight" unit="lb" points={series("weight")} />
        <Sparkline label="SpO2" unit="%" points={series("spo2")} low={92} high={100} />
        <Sparkline label="Temperature" unit="°F" points={series("temp")} low={97} high={99.5} />
      </div>
      {can(user.role, "administer") && r.status !== "DISCHARGED" && (
        <div className="card mb-6 p-4">
          <h2 className="mb-3 font-bold">Record vitals</h2>
          <ActionForm action={recordVitals} submitLabel="Save vitals" className="space-y-3">
            <input type="hidden" name="residentId" value={id} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[["bpSys", "BP systolic"], ["bpDia", "BP diastolic"], ["pulse", "Pulse"], ["resp", "Resp rate"], ["temp", "Temp °F"], ["spo2", "SpO2 %"], ["bg", "Blood sugar"], ["pain", "Pain 0-10"], ["weight", "Weight lb"]].map(([n, l]) => (
                <div key={n}><label className="label">{l}</label><input name={n} type="number" step={n === "temp" || n === "weight" ? "0.1" : "1"} min={0} inputMode="decimal" className="input" /></div>
              ))}
            </div>
            <input name="note" className="input" placeholder="Note (optional)" />
          </ActionForm>
        </div>
      )}
      {rows.length === 0 ? <Empty>No vitals recorded yet.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-200 bg-slate-50"><tr>{["When", "BP", "Pulse", "Resp", "Temp", "SpO2", "BG", "Pain", "Weight", "By", "Note"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((v) => (
                <tr key={v.id}>
                  <td className="td whitespace-nowrap">{fmtDateTime(v.takenAt)}</td>
                  <td className="td">{v.bpSys ? `${v.bpSys}/${v.bpDia}` : ""}</td>
                  <td className="td">{v.pulse ?? ""}</td><td className="td">{v.resp ?? ""}</td><td className="td">{v.temp?.toFixed(1) ?? ""}</td>
                  <td className="td">{v.spo2 ?? ""}</td><td className="td">{v.bg ?? ""}</td><td className="td">{v.pain ?? ""}</td><td className="td">{v.weight ?? ""}</td>
                  <td className="td">{v.user.initials}</td><td className="td text-xs text-slate-600">{v.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
