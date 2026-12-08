"use client";

import { useMemo, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { WitnessFields } from "@/components/witness-fields";
import { startPass } from "../actions";
import { dosesBetween } from "@/lib/schedule";

type Ord = { id: string; drug: string; times: string; type: string; units: number; onHand: number; controlled: boolean; startDate: string; endDate: string | null };
type Res = { id: string; name: string; color: string; orders: Ord[] };

function local(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function PassForm({ residents, initial }: { residents: Res[]; initial?: string }) {
  const [rid, setRid] = useState(initial && residents.some((r) => r.id === initial) ? initial : residents[0]?.id ?? "");
  const [back, setBack] = useState(() => local(new Date(new Date().getTime() + 24 * 3600000)));
  const r = residents.find((x) => x.id === rid);
  const suggestions = useMemo(() => {
    if (!r) return {};
    const from = new Date(), to = new Date(back);
    return Object.fromEntries(r.orders.map((o) => [o.id, o.type === "SCHEDULED" ? dosesBetween({ type: o.type, times: o.times, startDate: new Date(o.startDate), endDate: o.endDate ? new Date(o.endDate) : null, status: "ACTIVE" }, from, to).length * o.units : 0]));
  }, [r, back]);
  const [controlledPicked, setControlledPicked] = useState<Record<string, boolean>>({});

  if (!residents.length) return <p className="text-sm text-slate-500">No residents are in the building right now.</p>;
  return (
    <div className="card p-6">
      <ActionForm action={startPass} submitLabel="Sign out on pass" className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Resident</label>
            <select name="residentId" className="input" value={rid} onChange={(e) => setRid(e.target.value)}>
              {residents.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Expected back</label>
            <input type="datetime-local" name="expectedReturn" className="input" value={back} onChange={(e) => setBack(e.target.value)} required />
          </div>
          <div><label className="label">Going to</label><input name="destination" className="input" placeholder="e.g. Mother's home, Tucson" required /></div>
          <div><label className="label">Responsible adult &amp; phone</label><input name="responsibleParty" className="input" placeholder="e.g. Elena Ramirez (mother) 520-555-0177" required /></div>
        </div>
        {r && (
          <div>
            <div className="label">Medications to send</div>
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <table className="w-full">
                <thead className="bg-slate-50"><tr><th className="th">Medication</th><th className="th">Doses due while away</th><th className="th">On hand</th><th className="th w-32">Send</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {r.orders.map((o) => (
                    <tr key={`${rid}-${o.id}-${back}`}>
                      <td className="td font-bold">{o.drug} {o.controlled && <span className="text-xs text-violet-700">(controlled)</span>}<div className="text-xs font-normal text-slate-500">{o.type === "PRN" ? "As needed" : o.times.split(",").join(", ")}</div></td>
                      <td className="td">{o.type === "PRN" ? "—" : suggestions[o.id]}</td>
                      <td className="td">{o.onHand}</td>
                      <td className="td"><input name={`qty_${o.id}`} type="number" min={0} step="0.5" max={o.onHand} defaultValue={suggestions[o.id] ?? 0} className="input py-1.5" onChange={(e) => o.controlled && setControlledPicked((c) => ({ ...c, [o.id]: Number(e.target.value) > 0 }))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div><label className="label">Notes (optional)</label><input name="note" className="input" placeholder="e.g. Approved by BHP; reviewed med times with mother" /></div>
        {r?.orders.some((o) => o.controlled && (controlledPicked[o.id] ?? (suggestions[o.id] ?? 0) > 0)) && <WitnessFields title="Controlled meds leaving the building" />}
      </ActionForm>
    </div>
  );
}
