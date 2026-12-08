"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { INCIDENT_TYPES, MED_ERROR_TYPES } from "@/lib/incidents";
import { fileIncident } from "../actions";

type R = { id: string; label: string; orders: { id: string; label: string }[] };

export function IncidentForm({ residents, resident, type: initialType, local }: { residents: R[]; resident?: string; type?: string; local: string }) {
  const [rid, setRid] = useState(resident ?? "");
  const [type, setType] = useState(initialType && initialType in INCIDENT_TYPES ? initialType : "BEHAVIOR");
  const r = residents.find((x) => x.id === rid);
  const med = type === "MED_ERROR";
  return (
    <ActionForm action={fileIncident} submitLabel="File report" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label">Resident</label>
          <select name="residentId" className="input" value={rid} onChange={(e) => setRid(e.target.value)} required>
            <option value="" disabled>Choose…</option>
            {residents.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label">What kind of incident</label>
          <select name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(INCIDENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        <div><label className="label">When</label><input name="occurredAt" type="datetime-local" defaultValue={local} className="input" required /></div>
      </div>
      {med && (
        <div className="grid gap-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:grid-cols-2">
          <div>
            <label className="label">What went wrong</label>
            <select name="errorType" className="input" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {Object.entries(MED_ERROR_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Which medication</label>
            <select name="orderId" className="input" defaultValue="">
              <option value="">Not sure / more than one</option>
              {r?.orders.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">What did the prescriber say to do?</label>
            <input name="prescriberResponse" className="input" placeholder="e.g. Give now, resume normal schedule tomorrow. Monitor for drowsiness." />
            <p className="mt-1 text-xs text-amber-900">Arizona rules require telling the prescriber about a medication error right away and following their instructions. Call first, then record their answer here.</p>
          </div>
        </div>
      )}
      <div><label className="label">Where</label><input name="location" className="input" placeholder={med ? "e.g. Med room" : "e.g. Living room"} required /></div>
      <div><label className="label">What happened (just the facts: what you saw, heard and did)</label><textarea name="description" rows={4} className="input" required placeholder={med ? "e.g. Morning sertraline was not offered. Resident left for court at 7:15 before the pass and the dose was missed when he returned." : "e.g. Resident raised voice at peer over the TV remote, then slammed bedroom door. No physical contact."} /></div>
      <div><label className="label">Injuries observed</label><input name="injury" className="input" placeholder="None observed" /></div>
      <div><label className="label">What staff did</label><textarea name="actionsTaken" rows={3} className="input" required placeholder="e.g. Verbal de-escalation, moved peers to the patio, offered coping skills, notified BHP." /></div>
      <div className="flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="witnessed" /> Staff saw it happen</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="physicianNotified" /> {med ? "Prescriber notified" : "Physician / prescriber notified"}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="familyNotified" /> Family / guardian notified</label>
      </div>
    </ActionForm>
  );
}
