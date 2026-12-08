"use client";

import { useState } from "react";
import type { MedOrder } from "@prisma/client";
import { DrugNameInput } from "./drug-name-input";

const FORMS = ["tablet", "dressing", "stockings", "oxygen", "capsule", "liquid", "patch", "inhaler", "drops", "cream", "injection", "suppository", "powder"];
const ROUTES = ["PO", "SL", "topical", "inhaled", "ophthalmic", "otic", "nasal", "SubQ", "IM", "transdermal", "rectal", "G-tube"];
const PRESETS: [string, string, string][] = [
  ["Once daily (AM)", "08:00", "Once daily"],
  ["Twice daily", "08:00,20:00", "Twice daily"],
  ["Three times daily", "08:00,14:00,20:00", "Three times daily"],
  ["Four times daily", "08:00,12:00,16:00,20:00", "Four times daily"],
  ["At bedtime", "21:00", "At bedtime"],
];
const ORDER_SOURCES: [string, string][] = [
  ["PRESCRIPTION", "New prescription"],
  ["PHARMACY", "Pharmacy label / delivery"],
  ["HOSPITAL", "Hospital discharge"],
  ["ADMISSION", "Admission med list"],
  ["PHONE", "Phone order"],
];
const VITALS: [string, string][] = [["BP", "Blood pressure"], ["PULSE", "Pulse"], ["BG", "Blood sugar"], ["PAIN", "Pain score"], ["TEMP", "Temperature"], ["SPO2", "SpO2"]];

export function OrderFields({ residentId, o, replace, defaultSource }: { residentId: string; o?: MedOrder; replace?: boolean; defaultSource?: string }) {
  const [type, setType] = useState(o?.type ?? "SCHEDULED");
  const [times, setTimes] = useState(o?.times.split(",").join(", ") ?? "");
  const [freq, setFreq] = useState(o?.frequencyText ?? "");
  const [controlled, setControlled] = useState(o?.controlled ?? false);
  const [source, setSource] = useState(o?.orderSource ?? defaultSource ?? "PRESCRIPTION");
  const req = new Set((o?.requiredVitals ?? "").split(",").filter(Boolean));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <input type="hidden" name="residentId" value={residentId} />
      {replace && o && <input type="hidden" name="replaceId" value={o.id} />}

      <fieldset>
        <legend className="mb-2 text-sm font-bold">Where did this order come from?</legend>
        <div className="flex flex-wrap gap-2">
          {ORDER_SOURCES.map(([v, label]) => (
            <label key={v} className="chip has-[:checked]:chip-on cursor-pointer">
              <input type="radio" name="orderSource" value={v} className="sr-only" checked={source === v} onChange={() => setSource(v)} /> {label}
            </label>
          ))}
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <I label="Rx number (from the label)" name="rxNumber" d={o?.rxNumber} placeholder="Optional" />
        </div>
        {source === "PHONE" && (
          <label className="mt-3 flex items-start gap-2 rounded-m3-sm bg-clay-50 p-3 text-sm text-clay-900">
            <input type="checkbox" name="readBack" required className="mt-0.5 size-4" />
            <span>I read the whole order back to the prescriber and they confirmed it. (Phone orders must be signed by the prescriber later.)</span>
          </label>
        )}
        <p className="mt-2 text-xs text-slate-600">After you save, a second staff member checks the entry against the prescription or label.</p>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-bold">Medication or treatment</legend>
        <Sel label="Record on" name="category" options={["MED", "TREATMENT"]} labels={{ MED: "MAR (medication)", TREATMENT: "TAR (treatment)" }} d={o?.category ?? "MED"} />
        <div className="sm:col-span-2"><DrugNameInput defaultName={o?.drugName} defaultRxcui={o?.rxcui} /></div>
        <I label="Strength" name="strength" d={o?.strength} required placeholder="e.g. 10 mg" />
        <Sel label="Form" name="form" options={FORMS} d={o?.form ?? "tablet"} />
        <Sel label="Route" name="route" options={ROUTES} d={o?.route ?? "PO"} />
        <I label="Dose" name="doseText" d={o?.doseText} required placeholder="e.g. 1 tablet, 5 mL" />
        <I label="Units taken from stock per dose" name="doseUnits" type="number" step="0.5" d={String(o?.doseUnits ?? 1)} />
        <I label="Indication (what it's for)" name="indication" d={o?.indication} required />
        <I label="Prescriber" name="prescriber" d={o?.prescriber} required />
        <I label="Special instructions" name="instructions" d={o?.instructions} wide3 placeholder="e.g. Give with food. Crush OK." />
        <I label="What it looks like" name="appearance" d={o?.appearance} placeholder="e.g. white oval, M 30" />
        <I label="Card barcode (NDC)" name="ndc" d={o?.ndc ?? ""} placeholder="Scan or type the NDC" />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-bold">Schedule</legend>
        <div className="flex gap-2">
          {(["SCHEDULED", "PRN", "INJECTION"] as const).map((t) => (
            <label key={t} className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-bold ${type === t ? "border-brand-600 bg-brand-50 text-brand-900" : "border-slate-300 bg-paper"}`}>
              <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
              {t === "SCHEDULED" ? "Scheduled" : t === "PRN" ? "As needed (PRN)" : "Long-acting injection"}
            </label>
          ))}
        </div>
        {type === "INJECTION" ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label">Frequency (as written)</label>
              <input name="frequencyText" className="input" value={freq} onChange={(e) => setFreq(e.target.value)} placeholder="Every 4 weeks" required />
            </div>
            <I label="Days between injections" name="injectionDays" type="number" d={o?.injectionDays?.toString() ?? "28"} required />
            <p className="text-xs text-slate-500 sm:col-span-3">Given by a nurse or at a clinic. Staff record the date and site, and CareDose counts down to the next one.</p>
          </div>
        ) : type === "SCHEDULED" ? (
          <>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map(([label, t, f]) => (
                <button type="button" key={label} className="btn-secondary btn-sm" onClick={() => { setTimes(t.split(",").join(", ")); setFreq(f); }}>{label}</button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Times (24h, comma separated)</label>
                <input name="times" className="input" value={times} onChange={(e) => setTimes(e.target.value)} placeholder="08:00, 20:00" required />
              </div>
              <div>
                <label className="label">Frequency (as written)</label>
                <input name="frequencyText" className="input" value={freq} onChange={(e) => setFreq(e.target.value)} required />
              </div>
            </div>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="label">Frequency (as written)</label>
              <input name="frequencyText" className="input" value={freq} onChange={(e) => setFreq(e.target.value)} placeholder="Every 6 hours as needed" required />
            </div>
            <I label="Min hours between doses" name="prnMinHours" type="number" step="0.5" d={o?.prnMinHours?.toString()} />
            <I label="Max doses / 24h" name="prnMaxPerDay" type="number" d={o?.prnMaxPerDay?.toString()} />
            <I label="Follow-up after (minutes)" name="prnFollowUpMins" type="number" d={String(o?.prnFollowUpMins ?? 60)} />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <I label="Start date" name="startDate" type="date" d={o ? o.startDate.toISOString().slice(0, 10) : today} required />
          <I label="Stop date (optional)" name="endDate" type="date" d={o?.endDate?.toISOString().slice(0, 10)} />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Checks before giving</legend>
        <div className="flex flex-wrap gap-3">
          {VITALS.map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="requiredVitals" value={k} defaultChecked={req.has(k)} /> {l}
            </label>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <I label="Hold if pulse below" name="holdPulseBelow" type="number" d={o?.holdPulseBelow?.toString()} />
          <I label="Hold if systolic BP below" name="holdSbpBelow" type="number" d={o?.holdSbpBelow?.toString()} />
          <I label="Hold if blood sugar below" name="holdBgBelow" type="number" d={o?.holdBgBelow?.toString()} />
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Classification &amp; stock</legend>
        <div className="flex flex-wrap items-end gap-5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="psychotropic" defaultChecked={o?.psychotropic} /> Psychotropic (shows on the psychiatrist report)
          </label>
          <div className="min-w-56">
            <Sel label="High-alert watch-outs" name="highAlert" options={["", "CLOZAPINE", "LITHIUM", "MAT", "INSULIN", "ANTICOAG"]} labels={{ "": "None", CLOZAPINE: "Clozapine", LITHIUM: "Lithium", MAT: "MAT (buprenorphine / naltrexone)", INSULIN: "Insulin", ANTICOAG: "Blood thinner" }} d={o?.highAlert ?? ""} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="controlled" checked={controlled} onChange={(e) => setControlled(e.target.checked)} />
          Controlled substance (tracked on the count sheet)
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          {controlled && <Sel label="DEA schedule" name="schedule" options={["II", "III", "IV", "V"]} d={o?.schedule ?? "II"} />}
          {!replace && !o && <I label="Quantity on hand now" name="quantityOnHand" type="number" step="0.5" d="0" />}
          <I label="Refill alert at or below" name="refillThreshold" type="number" step="0.5" d={String(o?.refillThreshold ?? 7)} />
        </div>
      </fieldset>
    </div>
  );
}

function I({ label, name, d, type = "text", required, placeholder, step, wide, wide3 }: { label: string; name: string; d?: string; type?: string; required?: boolean; placeholder?: string; step?: string; wide?: boolean; wide3?: boolean }) {
  return (
    <div className={wide3 ? "sm:col-span-3" : wide ? "sm:col-span-2" : ""}>
      <label className="label">{label}</label>
      <input name={name} type={type} step={step} defaultValue={d} required={required} placeholder={placeholder} className="input" min={type === "number" ? 0 : undefined} />
    </div>
  );
}

function Sel({ label, name, options, d, labels }: { label: string; name: string; options: string[]; d: string; labels?: Record<string, string> }) {
  return (
    <div>
      <label className="label">{label}</label>
      <select name={name} defaultValue={d} className="input">
        {options.map((x) => <option key={x} value={x}>{labels?.[x] ?? x}</option>)}
      </select>
    </div>
  );
}
