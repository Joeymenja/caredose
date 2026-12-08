"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { FIELD_TYPES, type FieldType, type FormField } from "@/lib/forms";

let n = 0;
const newId = () => `q${Date.now().toString(36)}${(n++).toString(36)}`;

/** Build a form one question at a time. The result goes to the server as JSON. */
export function FormBuilder() {
  const [fields, setFields] = useState<FormField[]>(() => [{ id: newId(), label: "", type: "text", required: true }]);
  const set = (i: number, patch: Partial<FormField>) => setFields((f) => f.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => setFields((f) => { const g = [...f]; const [x] = g.splice(i, 1); g.splice(i + d, 0, x); return g; });
  return (
    <div className="space-y-3">
      <input type="hidden" name="fields" value={JSON.stringify(fields)} />
      {fields.map((f, i) => (
        <div key={f.id} className="rounded-m3-lg bg-slate-100 p-4" data-builder-field>
          <div className="flex flex-wrap items-start gap-3">
            <span className="mt-2 text-sm font-semibold text-slate-500">{i + 1}.</span>
            <div className="min-w-[14rem] flex-1">
              <input className="input" placeholder="Question, e.g. Fridge temperature (°F)" value={f.label} onChange={(e) => set(i, { label: e.target.value })} aria-label={`Question ${i + 1}`} />
            </div>
            <select className="input w-auto" value={f.type} onChange={(e) => set(i, { type: e.target.value as FieldType, options: ["choice", "check"].includes(e.target.value) ? f.options ?? ["", ""] : undefined })} aria-label="Answer type">
              {Object.entries(FIELD_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          {(f.type === "choice" || f.type === "check") && (
            <div className="ml-7 mt-2 space-y-1.5">
              {(f.options ?? []).map((o, k) => (
                <div key={k} className="flex items-center gap-2">
                  <input className="input max-w-sm py-1.5 text-sm" placeholder={`Option ${k + 1}`} value={o} onChange={(e) => set(i, { options: f.options!.map((x, m) => (m === k ? e.target.value : x)) })} />
                  <button type="button" className="btn-text btn-sm" onClick={() => set(i, { options: f.options!.filter((_, m) => m !== k) })} aria-label="Remove option"><Trash2 size={14} /></button>
                </div>
              ))}
              <button type="button" className="btn-text btn-sm" onClick={() => set(i, { options: [...(f.options ?? []), ""] })}><Plus size={14} /> Add option</button>
            </div>
          )}
          <div className="ml-7 mt-2 flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!f.required} onChange={(e) => set(i, { required: e.target.checked })} /> Required</label>
            <button type="button" className="btn-text btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
            <button type="button" className="btn-text btn-sm" disabled={i === fields.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
            {fields.length > 1 && <button type="button" className="btn-text btn-sm text-rose-700" onClick={() => setFields((g) => g.filter((_, j) => j !== i))}><Trash2 size={14} /> Remove</button>}
          </div>
        </div>
      ))}
      <button type="button" className="btn-tonal" onClick={() => setFields((f) => [...f, { id: newId(), label: "", type: "text", required: false }])}><Plus size={16} /> Add a question</button>
    </div>
  );
}
