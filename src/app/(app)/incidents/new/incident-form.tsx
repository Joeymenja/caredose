"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Wizard, type WizardStep } from "@/components/wizard";
import { INCIDENT_TYPES, MED_ERROR_TYPES } from "@/lib/incidents";
import { fileIncident } from "../actions";

type R = { id: string; label: string; orders: { id: string; label: string }[] };

export function IncidentForm({ residents, resident, type: initialType, local }: { residents: R[]; resident?: string; type?: string; local: string }) {
  const [rid, setRid] = useState(resident ?? "");
  const [type, setType] = useState(initialType && initialType in INCIDENT_TYPES ? initialType : "BEHAVIOR");
  const r = residents.find((x) => x.id === rid);
  const med = type === "MED_ERROR";
  const steps: WizardStep[] = [
    { title: "Who and when", content: (
      <div className="grid gap-4 sm:grid-cols-2">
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
        <div><label className="label">Where</label><input name="location" className="input" placeholder={med ? "e.g. Med room" : "e.g. Living room"} required /></div>
      </div>
    ) },
    ...(med ? [{ title: "The med error", hint: "Arizona rules: tell the prescriber right away and follow their instructions. Call first, then record their answer.", content: (
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">What went wrong</label>
          <select name="errorType" className="input" required defaultValue="">
            <option value="" disabled>Choose…</option>
            {Object.entries(MED_ERROR_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Which med</label>
          <select name="orderId" className="input" defaultValue="">
            <option value="">Not sure / more than one</option>
            {r?.orders.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label">What did the prescriber say to do?</label>
          <input name="prescriberResponse" className="input" placeholder="e.g. Give now, resume normal schedule tomorrow. Monitor for drowsiness." />
        </div>
      </div>
    ) }] : []),
    { title: "What happened", hint: "Just the facts: what you saw, heard and did.", content: (
      <div className="space-y-4">
        <div><label className="label">What happened</label><textarea name="description" rows={5} className="input" required placeholder={med ? "e.g. Morning sertraline was not offered. Resident left for court at 7:15 before the pass and the dose was missed when he returned." : "e.g. Resident raised voice at peer over the TV remote, then slammed bedroom door. No physical contact."} /></div>
        <div><label className="label">Injuries seen</label><input name="injury" className="input" placeholder="None observed" /></div>
      </div>
    ) },
    { title: "What you did", content: (
      <div className="space-y-4">
        <div><label className="label">What staff did</label><textarea name="actionsTaken" rows={3} className="input" required placeholder="e.g. Verbal de-escalation, moved peers to the patio, offered coping skills, notified BHP." /></div>
        <div className="flex flex-col gap-3 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="witnessed" className="size-4" /> Staff saw it happen</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="physicianNotified" className="size-4" /> {med ? "Prescriber told" : "Doctor or prescriber told"}</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="familyNotified" className="size-4" /> Family or guardian told</label>
        </div>
      </div>
    ) },
  ];
  return (
    <ActionForm action={fileIncident} submitLabel={null} className="space-y-4">
      <Wizard
        steps={steps}
        submitLabel="File report"
        review={(d) => {
          const v = (k: string) => String(d.get(k) ?? "").trim();
          return (
            <div className="rounded-m3-lg bg-slate-100 p-5 text-sm text-slate-800">
              <div className="text-lg text-slate-900">{INCIDENT_TYPES[v("type") as keyof typeof INCIDENT_TYPES]}: {residents.find((x) => x.id === v("residentId"))?.label}</div>
              <div className="text-slate-600">{v("occurredAt").replace("T", " ")} · {v("location")}</div>
              {med && <div className="mt-2">Error: {MED_ERROR_TYPES[v("errorType") as keyof typeof MED_ERROR_TYPES] ?? "—"}. Prescriber said: {v("prescriberResponse") || "—"}</div>}
              <p className="mt-2 whitespace-pre-wrap">{v("description")}</p>
              <p className="mt-2"><b className="font-medium">Staff did:</b> {v("actionsTaken")}</p>
              <p className="mt-1 text-slate-600">Injuries: {v("injury") || "None observed"} · {[d.get("witnessed") && "witnessed", d.get("physicianNotified") && "prescriber told", d.get("familyNotified") && "family told"].filter(Boolean).join(", ") || "nobody notified yet"}</p>
            </div>
          );
        }}
      />
    </ActionForm>
  );
}
