"use client";

import { useRef, useState } from "react";
import { Check, ChevronLeft } from "lucide-react";

export type WizardStep = { title: string; hint?: string; optional?: boolean; content: React.ReactNode };

/**
 * Step-by-step form (progressive disclosure): one small group of questions at a time, then a
 * review screen before saving. Every step stays in the form, only hidden, so one submit sends
 * everything. "Next" checks only the current step's fields.
 */
export function Wizard({ steps, review, submitLabel = "Save", extraOnReview, reviewHint = "Read it over once. Tap a step above to fix anything." }: { steps: WizardStep[]; review: (data: FormData) => React.ReactNode; submitLabel?: string; extraOnReview?: React.ReactNode; reviewHint?: string }) {
  const [at, setAt] = useState(0);
  const [data, setData] = useState<FormData | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const total = steps.length + 1; // + review
  const onReview = at === steps.length;

  function valid(i: number) {
    const el = stepRefs.current[i];
    if (!el) return true;
    const fields = [...el.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")];
    const bad = fields.find((f) => !f.checkValidity());
    if (bad) { bad.reportValidity(); return false; }
    return true;
  }
  function go(i: number) {
    if (i > at) for (let s = at; s < i; s++) if (!valid(s)) { setAt(s); return; }
    if (i === steps.length) { const form = root.current?.closest("form"); setData(form ? new FormData(form) : null); }
    setAt(i);
    root.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  return (
    <div
      ref={root}
      className="scroll-mt-24"
      onKeyDown={(e) => {
        // Enter moves to the next step instead of saving half a form.
        const t = e.target as HTMLElement;
        if (e.key === "Enter" && t.tagName === "INPUT" && !onReview) { e.preventDefault(); go(at + 1); }
      }}
    >
      <ol className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="Steps">
        {[...steps.map((s) => s.title), "Check and save"].map((t, i) => (
          <li key={t} className="flex items-center gap-2">
            <button type="button" onClick={() => go(i)} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${i === at ? "bg-brand-100 font-medium text-brand-900" : i < at ? "text-brand-800 hover:bg-slate-100" : "text-slate-500 hover:bg-slate-100"}`}>
              <span className={`grid size-6 place-items-center rounded-full text-xs ${i < at ? "bg-brand-700 text-white" : i === at ? "bg-brand-700 text-white" : "bg-slate-200 text-slate-600"}`}>{i < at ? <Check size={14} /> : i + 1}</span>
              <span className="hidden sm:inline">{t}</span>
            </button>
            {i < total - 1 && <span className="hidden h-px w-4 bg-slate-300 sm:block" />}
          </li>
        ))}
      </ol>

      {steps.map((s, i) => (
        <div key={s.title} ref={(el) => { stepRefs.current[i] = el; }} hidden={i !== at}>
          <h2 className="text-2xl">{s.title}</h2>
          {s.hint && <p className="mt-1 text-sm text-slate-600">{s.hint}</p>}
          <div className="mt-5">{s.content}</div>
        </div>
      ))}

      {onReview && (
        <div>
          <h2 className="text-2xl">Check and save</h2>
          <p className="mt-1 text-sm text-slate-600">{reviewHint}</p>
          <div className="mt-5">{data && review(data)}</div>
          {extraOnReview && <div className="mt-4">{extraOnReview}</div>}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        {at > 0 && <button type="button" className="btn-text" onClick={() => go(at - 1)}><ChevronLeft size={18} /> Back</button>}
        <span className="text-sm text-slate-500">Step {at + 1} of {total}</span>
        <span className="flex-1" />
        {!onReview && steps[at].optional && <button type="button" className="btn-text" onClick={() => go(at + 1)}>Skip</button>}
        {!onReview ? <button key="next" type="button" className="btn-primary" onClick={() => go(at + 1)}>Next</button> : <button key="submit" type="submit" className="btn-primary">{submitLabel}</button>}
      </div>
    </div>
  );
}
