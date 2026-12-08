import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { INCIDENT_TYPES } from "@/lib/incidents";
import { fileIncident } from "../actions";

export default async function NewIncident({ searchParams }: { searchParams: Promise<{ resident?: string }> }) {
  await requireUser("notes");
  const { resident } = await searchParams;
  const residents = await db.resident.findMany({ where: { status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } });
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return (
    <>
      <PageHeader title="Report an incident" subtitle="Stick to facts: what you saw, heard and did." />
      <div className="card p-6">
        <ActionForm action={fileIncident} submitLabel="File report" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Resident</label>
              <select name="residentId" className="input" defaultValue={resident ?? ""} required>
                <option value="" disabled>Choose…</option>
                {residents.map((r) => <option key={r.id} value={r.id}>{residentName(r)} ({r.room})</option>)}
              </select>
            </div>
            <div>
              <label className="label">Type</label>
              <select name="type" className="input" defaultValue="FALL">{Object.entries(INCIDENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </div>
            <div><label className="label">When</label><input name="occurredAt" type="datetime-local" defaultValue={local} className="input" required /></div>
          </div>
          <div><label className="label">Where</label><input name="location" className="input" placeholder="e.g. Resident's bathroom, room 104" required /></div>
          <div><label className="label">What happened</label><textarea name="description" rows={4} className="input" placeholder="Found resident sitting on floor beside bed at 02:15. Resident said she was trying to reach the bathroom..." required /></div>
          <div><label className="label">Injuries observed</label><input name="injury" className="input" placeholder="None observed / skin tear left forearm 2 cm..." /></div>
          <div><label className="label">Actions taken</label><textarea name="actionsTaken" rows={3} className="input" placeholder="Checked vitals, assisted up with 2 staff, first aid, neuro checks started..." required /></div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="witnessed" /> Witnessed by staff</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="physicianNotified" /> Physician notified</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="familyNotified" /> Family / POA notified</label>
          </div>
        </ActionForm>
      </div>
    </>
  );
}
