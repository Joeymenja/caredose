"use client";

import { useState } from "react";
import type { MedOrder } from "@prisma/client";
import { DrugNameInput } from "./drug-name-input";
import { Wizard, type WizardStep } from "./wizard";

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
const ROUTE_LABELS: Record<string, string> = { PO: "By mouth", SL: "Under the tongue", topical: "On the skin", inhaled: "Inhaled", ophthalmic: "In the eye", otic: "In the ear", nasal: "In the nose", SubQ: "Shot under the skin", IM: "Shot in the muscle", transdermal: "Patch", rectal: "Rectal", "G-tube": "G-tube" };
const VITALS: [string, string][] = [["BP", "Blood pressure"], ["PULSE", "Pulse"], ["BG", "Blood sugar"], ["PAIN", "Pain score"], ["TEMP", "Temperature"], ["SPO2", "SpO2"]];

export function OrderFields({ residentId, o, replace, defaultSource, submitLabel, extraOnReview }: { residentId: string; o?: MedOrder; replace?: boolean; defaultSource?: string; submitLabel?: string; extraOnReview?: React.ReactNode }) {
  const [type, setType] = useState(o?.type ?? "SCHEDULED");
  const [times, setTimes] = useState(o?.times.split(",").join(", ") ?? "");
  const [freq, setFreq] = useState(o?.frequencyText ?? "");
  const [controlled, setControlled] = useState(o?.controlled ?? false);
  const [source, setSource] = useState(o?.orderSource ?? defaultSource ?? "PRESCRIPTION");
  const req = new Set((o?.requiredVitals ?? "").split(",").filter(Boolean));
  const today = new Date().toISOString().slice(0, 10);

  const steps: WizardStep[] = [
    {
      title: "Where it's from",
      hint: "Have the prescription, pharmacy label or discharge papers in front of you.",
      content: (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {ORDER_SOURCES.map(([v, label]) => (
              <label key={v} className="chip has-[:checked]:chip-on cursor-pointer">
                <input type="radio" name="orderSource" value={v} className="sr-only" checked={source === v} onChange={() => setSource(v)} /> {label}
              </label>
            ))}
          </div>
          {source === "PHONE" && (
            <label className="flex items-start gap-2 rounded-m3-sm bg-clay-50 p-3 text-sm text-clay-900">
              <input type="checkbox" name="readBack" required className="mt-0.5 size-4" />
              <span>I read the whole order back to the prescriber and they confirmed it. (Phone orders must be signed by the prescriber later.)</span>
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <I label="Prescriber" name="prescriber" d={o?.prescriber} required placeholder="e.g. Dr. Anika Patel" />
            <I label="Rx number (optional)" name="rxNumber" d={o?.rxNumber} placeholder="From the pharmacy label" />
          </div>
        </div>
      ),
    },
    {
      title: "Which med",
      hint: "Start typing and pick it from the list, then copy the strength and dose from the label.",
      content: (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-3"><DrugNameInput defaultName={o?.drugName} defaultRxcui={o?.rxcui} /></div>
          <I label="Strength" name="strength" d={o?.strength} required placeholder="e.g. 50 mg" />
          <I label="Dose (how much each time)" name="doseText" d={o?.doseText} required placeholder="e.g. 1 tablet" wide />
          <Sel label="Form" name="form" options={FORMS} d={o?.form ?? "tablet"} />
          <Sel label="How it's taken" name="route" options={ROUTES} d={o?.route ?? "PO"} labels={ROUTE_LABELS} />
          <I label="Pills or units per dose" name="doseUnits" type="number" step="0.5" d={String(o?.doseUnits ?? 1)} />
        </div>
      ),
    },
    {
      title: "When",
      hint: "Pick a common schedule or type the times.",
      content: (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(["SCHEDULED", "PRN", "INJECTION"] as const).map((t) => (
              <label key={t} className="chip has-[:checked]:chip-on cursor-pointer">
                <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
                {t === "SCHEDULED" ? "Every day at set times" : t === "PRN" ? "Only when needed (PRN)" : "Long-acting shot"}
              </label>
            ))}
          </div>
          {type === "INJECTION" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="label">How often (as written)</label>
                <input name="frequencyText" className="input" value={freq} onChange={(e) => setFreq(e.target.value)} placeholder="Every 4 weeks" required />
              </div>
              <I label="Days between shots" name="injectionDays" type="number" d={o?.injectionDays?.toString() ?? "28"} required />
              <p className="text-xs text-slate-500 sm:col-span-3">Given at a clinic or by a nurse. Staff record the date and site, and CareDose counts down to the next one.</p>
            </div>
          ) : type === "SCHEDULED" ? (
            <>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map(([label, t, f]) => (
                  <button type="button" key={label} className={`chip ${times === t.split(",").join(", ") ? "chip-on" : ""}`} onClick={() => { setTimes(t.split(",").join(", ")); setFreq(f); }}>{label}</button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Times (24-hour, comma between)</label>
                  <input name="times" className="input" value={times} onChange={(e) => setTimes(e.target.value)} placeholder="08:00, 20:00" required />
                </div>
                <div>
                  <label className="label">How often (as written on the label)</label>
                  <input name="frequencyText" className="input" value={freq} onChange={(e) => setFreq(e.target.value)} required />
                </div>
              </div>
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <label className="label">How often (as written)</label>
                <input name="frequencyText" className="input" value={freq} onChange={(e) => setFreq(e.target.value)} placeholder="Every 6 hours as needed" required />
              </div>
              <I label="At least this many hours apart" name="prnMinHours" type="number" step="0.5" d={o?.prnMinHours?.toString()} />
              <I label="No more than (doses a day)" name="prnMaxPerDay" type="number" d={o?.prnMaxPerDay?.toString()} />
              <I label="Check if it helped after (min)" name="prnFollowUpMins" type="number" d={String(o?.prnFollowUpMins ?? 60)} />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <I label="Start date" name="startDate" type="date" d={o ? o.startDate.toISOString().slice(0, 10) : today} required />
            <I label="Stop date (if the order has one)" name="endDate" type="date" d={o?.endDate?.toISOString().slice(0, 10)} />
          </div>
        </div>
      ),
    },
    {
      title: "What it's for",
      hint: "Staff see this at every pass, in plain words.",
      content: (
        <div className="grid gap-4 sm:grid-cols-2">
          <I label="What it's for" name="indication" d={o?.indication} required placeholder="e.g. Depression, Sleep" wide />
          <I label="Special instructions (optional)" name="instructions" d={o?.instructions} wide placeholder="e.g. Give with food. Don't crush." />
          <I label="What the pill looks like (optional)" name="appearance" d={o?.appearance} placeholder="e.g. White oval, M 30" />
          {!replace && !o && <I label="How many on hand right now" name="quantityOnHand" type="number" step="0.5" d="0" />}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="psychotropic" defaultChecked={o?.psychotropic} className="size-4" /> Psych med (shows on the psychiatrist report)
          </label>
        </div>
      ),
    },
    {
      title: "Safety extras",
      optional: true,
      hint: "Most meds need nothing here. Skip unless the order says to check vitals, it's a controlled med, or it's high-alert.",
      content: (
        <div className="space-y-5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="controlled" checked={controlled} onChange={(e) => setControlled(e.target.checked)} className="size-4" />
            Controlled med (counted at every key handoff)
          </label>
          {controlled && <div className="max-w-xs"><Sel label="Schedule" name="schedule" options={["II", "III", "IV", "V"]} d={o?.schedule ?? "II"} /></div>}
          <details open={!!(o?.requiredVitals || o?.holdPulseBelow || o?.holdSbpBelow || o?.holdBgBelow)}>
            <summary className="cursor-pointer text-sm font-medium">Check vitals before giving</summary>
            <div className="mt-3 flex flex-wrap gap-3">
              {VITALS.map(([k, l]) => (
                <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name="requiredVitals" value={k} defaultChecked={req.has(k)} /> {l}</label>
              ))}
            </div>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <I label="Hold if pulse below" name="holdPulseBelow" type="number" d={o?.holdPulseBelow?.toString()} />
              <I label="Hold if top BP number below" name="holdSbpBelow" type="number" d={o?.holdSbpBelow?.toString()} />
              <I label="Hold if blood sugar below" name="holdBgBelow" type="number" d={o?.holdBgBelow?.toString()} />
            </div>
          </details>
          <details open={!!o?.highAlert}>
            <summary className="cursor-pointer text-sm font-medium">High-alert med</summary>
            <div className="mt-3 max-w-sm"><Sel label="Watch-outs to show staff" name="highAlert" options={["", "CLOZAPINE", "LITHIUM", "MAT", "INSULIN", "ANTICOAG"]} labels={{ "": "None", CLOZAPINE: "Clozapine", LITHIUM: "Lithium", MAT: "MAT (buprenorphine / naltrexone)", INSULIN: "Insulin", ANTICOAG: "Blood thinner" }} d={o?.highAlert ?? ""} /></div>
          </details>
          <details>
            <summary className="cursor-pointer text-sm font-medium">Barcode, refill alert, treatment sheet</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <I label="Card barcode (NDC)" name="ndc" d={o?.ndc ?? ""} placeholder="Scan or type" />
              <I label="Refill alert at or below" name="refillThreshold" type="number" step="0.5" d={String(o?.refillThreshold ?? 7)} />
              <Sel label="Record on" name="category" options={["MED", "TREATMENT"]} labels={{ MED: "MAR (medication)", TREATMENT: "TAR (treatment, e.g. wound care)" }} d={o?.category ?? "MED"} />
            </div>
          </details>
        </div>
      ),
    },
  ];

  return (
    <>
      <input type="hidden" name="residentId" value={residentId} />
      {replace && o && <input type="hidden" name="replaceId" value={o.id} />}
      <Wizard steps={steps} review={(d) => <OrderReview d={d} />} submitLabel={submitLabel ?? (replace ? "Save the change" : "Save med")} extraOnReview={extraOnReview} reviewHint="Read it once against the prescription or label. Tap a step above to fix anything." />
    </>
  );
}

function OrderReview({ d }: { d: FormData }) {
  const v = (k: string) => String(d.get(k) ?? "").trim();
  const type = v("type");
  const when = type === "PRN" ? `only when needed, ${v("frequencyText").toLowerCase()}${v("prnMinHours") ? `, at least ${v("prnMinHours")} hours apart` : ""}${v("prnMaxPerDay") ? `, no more than ${v("prnMaxPerDay")} a day` : ""}` : type === "INJECTION" ? `every ${v("injectionDays")} days (shot)` : `${v("frequencyText").toLowerCase()} at ${v("times").split(",").map((t) => clock12(t.trim())).join(", ")}`;
  const src = ORDER_SOURCES.find(([k]) => k === v("orderSource"))?.[1] ?? "";
  const extras = [d.get("controlled") && `Controlled (C-${v("schedule")})`, d.get("psychotropic") && "Psych med", v("highAlert") && `High alert: ${v("highAlert").toLowerCase()}`, d.getAll("requiredVitals").length && `Check ${d.getAll("requiredVitals").join(", ").toLowerCase()} first`].filter(Boolean);
  return (
    <div className="rounded-m3-lg bg-slate-100 p-5">
      <div className="text-xl text-slate-900">{v("drugName") || "(no name)"} {v("strength")}</div>
      <div className="mt-1 text-slate-800">{v("doseText")} {ROUTE_LABELS[v("route")]?.toLowerCase() ?? v("route")}, {when}</div>
      <div className="mt-1 text-slate-700">For {v("indication").toLowerCase()}{v("instructions") ? `. ${v("instructions")}` : ""}</div>
      {v("appearance") && <div className="text-sm text-slate-600">Looks like: {v("appearance")}</div>}
      {extras.length > 0 && <div className="mt-2 text-sm text-slate-700">{extras.join(" · ")}</div>}
      <div className="mt-3 border-t border-slate-300 pt-3 text-sm text-slate-600">{src} · {v("prescriber")}{v("rxNumber") ? ` · Rx ${v("rxNumber")}` : ""} · starts {v("startDate")}{v("endDate") ? `, stops ${v("endDate")}` : ""}</div>
      <p className="mt-3 text-xs text-slate-600">After you save, another staff member does the second check against the prescription.</p>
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

function clock12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h)) return hhmm;
  return `${h % 12 || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
