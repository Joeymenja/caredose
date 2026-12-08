"use client";

import { useState, useTransition } from "react";
import { Check, X, PauseCircle, MoreHorizontal } from "lucide-react";
import { recordAdministration, recordFollowUp, voidAdministration, acknowledgeOrders } from "@/app/(app)/pass/actions";

const REASONS: Record<string, string[]> = {
  REFUSED: ["Declined", "Declined, re-offered after 15+ min and declined again", "Says they don't need it / don't like side effects", "Asleep, would not wake", "Spit out / didn't swallow (cheeked)"],
  HELD: ["Hold parameter met (vitals)", "Nurse / prescriber said to hold", "Resident ill / vomiting", "Waiting on a lab result"],
  AWAY: ["On home pass", "At appointment / court", "Hospital / ER", "Out on outing", "AWOL / left without notice"],
  UNAVAILABLE: ["Not delivered by pharmacy", "Out of stock", "Damaged / dropped"],
};

const RIGHTS = [
  ["person", "Right person", "Face matches the photo"],
  ["med", "Right med", "Label matches this screen"],
  ["dose", "Right dose", "Amount matches"],
  ["route", "Right route", "By mouth, under tongue…"],
  ["time", "Right time", "Within the window"],
] as const;

type Mode = "GIVEN" | "REFUSED" | "HELD" | "AWAY" | "UNAVAILABLE";

type Props = {
  orderId: string;
  drug: string;
  scheduledFor?: string | null;
  isPrn: boolean;
  requiredVitals: string;
  canGive: boolean;
  late?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  takenWord?: string;
  selfAdmin?: boolean;
  userInitials: string;
  onPass?: boolean;
  holds?: { pulse?: number | null; sbp?: number | null; bg?: number | null };
};

export function RecordDose({ orderId, drug, scheduledFor, isPrn, requiredVitals, canGive, late, disabled, disabledReason, takenWord = "Taken", selfAdmin, userInitials, onPass, holds }: Props) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ msg: string; status: Mode; at: string } | null>(null);
  const [rights, setRights] = useState<Record<string, boolean>>({});
  const [observed, setObserved] = useState(!selfAdmin);
  const [before, setBefore] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const [reading, setReading] = useState<Record<string, number>>({});
  const [holdNote, setHoldNote] = useState("");
  // Live hold check: block signing the moment a reading crosses the order's hold limit.
  const holdHits = [
    holds?.pulse != null && reading.pulse != null && reading.pulse < holds.pulse && `pulse ${reading.pulse} is under ${holds.pulse}`,
    holds?.sbp != null && reading.bpSys != null && reading.bpSys < holds.sbp && `BP top number ${reading.bpSys} is under ${holds.sbp}`,
    holds?.bg != null && reading.bg != null && reading.bg < holds.bg && `blood sugar ${reading.bg} is under ${holds.bg}`,
  ].filter(Boolean) as string[];
  const need = requiredVitals.split(",").filter(Boolean);
  const allRights = RIGHTS.every(([k]) => rights[k]);

  if (!canGive) return null;
  if (done)
    return (
      <div className="flex items-center gap-3 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
        <span className="initials text-2xl">{userInitials}</span>
        <span className="font-bold">{done.msg}</span>
        <span className="text-brand-700/70">{done.at}</span>
      </div>
    );

  function submit(form: FormData) {
    setError(null);
    const v = (k: string) => (form.get(k) as string) || undefined;
    start(async () => {
      const res = await recordAdministration({
        orderId,
        scheduledFor: scheduledFor ?? null,
        status: mode!,
        reason: v("reason") === "__other" ? v("reasonOther") : v("reason"),
        note: v("note"),
        rightsChecked: mode === "GIVEN" ? allRights : false,
        observed: mode === "GIVEN" ? observed : false,
        prnBefore: before ?? undefined,
        vitals: { bpSys: v("bpSys"), bpDia: v("bpDia"), pulse: v("pulse"), bg: v("bg"), pain: v("pain"), temp: v("temp"), spo2: v("spo2") } as never,
      });
      if (res.ok) setDone({ msg: res.message ?? "Saved", status: mode!, at: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) });
      else setError(res.error);
    });
  }

  if (!mode) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary min-w-28" disabled={disabled || onPass} onClick={() => setMode("GIVEN")} data-action="give">
          <Check size={16} strokeWidth={3} /> {isPrn ? `Give PRN` : takenWord}
        </button>
        {!isPrn && (
          <>
            <button className="btn-secondary" onClick={() => setMode("REFUSED")} disabled={disabled && !onPass}><X size={15} /> Refused</button>
            <button className="btn-secondary" onClick={() => setMode("HELD")} disabled={disabled && !onPass}><PauseCircle size={15} /> Hold</button>
            <label className="relative">
              <span className="btn-secondary pointer-events-none"><MoreHorizontal size={15} /> {onPass ? "Away" : "Other"}</span>
              <select className="absolute inset-0 cursor-pointer opacity-0" value="" onChange={(e) => setMode(e.target.value as Mode)} aria-label="Other outcome">
                <option value="" disabled>Other…</option>
                <option value="AWAY">Resident away</option>
                <option value="UNAVAILABLE">Med unavailable</option>
              </select>
            </label>
          </>
        )}
        {(disabled || onPass) && disabledReason && <span className="text-xs font-semibold text-slate-500">{disabledReason}</span>}
      </div>
    );
  }

  const reasons = mode === "GIVEN" ? [] : REASONS[mode];
  const titles: Record<Mode, string> = { GIVEN: isPrn ? `Give ${drug}` : `Sign for ${drug}`, REFUSED: "Record refusal", HELD: "Record hold", AWAY: "Resident away", UNAVAILABLE: "Med unavailable" };
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (["pulse", "bpSys", "bg"].includes(t.name)) setReading((r) => { const n = { ...r }; if (t.value === "") delete n[t.name]; else n[t.name] = Number(t.value); return n; });
      }}
      className="mt-1 space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 animate-rise">
      <div className="flex items-center justify-between">
        <div className="text-[15px] font-extrabold">{titles[mode]}</div>
        <button type="button" className="text-xs font-bold text-slate-500 hover:text-slate-800" onClick={() => { setMode(null); setError(null); }}>Cancel</button>
      </div>

      {mode === "GIVEN" && (
        <div>
          <div className="label">Check before you sign</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {RIGHTS.map(([k, label, hint]) => (
              <button
                type="button"
                key={k}
                data-right={k}
                onClick={() => setRights((r) => ({ ...r, [k]: !r[k] }))}
                className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${rights[k] ? "border-brand-500 bg-brand-50 text-brand-800" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"}`}
              >
                <span className="flex items-center gap-1.5 text-sm font-extrabold">
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${rights[k] ? "border-brand-600 bg-brand-600 text-white" : "border-slate-400"}`}>{rights[k] && <Check size={11} strokeWidth={4} />}</span>
                  {label}
                </span>
                <span className="text-[11px] opacity-75">{hint}</span>
              </button>
            ))}
          </div>
          {!allRights && (
            <button type="button" className="mt-2 text-xs font-bold text-brand-700 hover:underline" onClick={() => setRights(Object.fromEntries(RIGHTS.map(([k]) => [k, true])))}>
              All five checked
            </button>
          )}
        </div>
      )}

      {mode === "GIVEN" && need.length > 0 && (
        <div>
          <div className="label">Take these first</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {need.includes("BP") && (<><Field name="bpSys" label="BP top number" /><Field name="bpDia" label="BP bottom number" /></>)}
            {need.includes("PULSE") && <Field name="pulse" label="Pulse" />}
            {need.includes("BG") && <Field name="bg" label="Blood sugar" />}
            {need.includes("PAIN") && <Field name="pain" label="Pain 0-10" max={10} />}
            {need.includes("TEMP") && <Field name="temp" label="Temp °F" step="0.1" />}
            {need.includes("SPO2") && <Field name="spo2" label="Oxygen %" max={100} />}
          </div>
        </div>
      )}

      {mode === "GIVEN" && holdHits.length > 0 && (
        <div role="alert" data-hold-alert className="rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white">
          <div className="text-base font-bold">Hold this dose</div>
          <div>The order says to hold it: {holdHits.join(" and ")}.</div>
          <button type="button" className="mt-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-rose-700" onClick={() => { setHoldNote(`Hold parameter met: ${holdHits.join(", ")}`); setMode("HELD"); setError(null); }}>
            Record a hold instead
          </button>
        </div>
      )}

      {mode === "GIVEN" && isPrn && (
        <>
          <div>
            <label className="label" htmlFor={`reason-${orderId}`}>What&apos;s going on? (reason for PRN)</label>
            <input id={`reason-${orderId}`} name="reason" className="input" required placeholder="e.g. Anxious and pacing after a phone call; tried breathing first" />
          </div>
          <Scale label="How intense is it right now? (0 = none, 10 = worst)" value={before} onChange={setBefore} />
        </>
      )}

      {mode === "GIVEN" && (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" checked={observed} onChange={(e) => setObserved(e.target.checked)} className="h-5 w-5 accent-brand-600" />
          <span><b>I watched them take it.</b> <span className="text-slate-500">{selfAdmin ? "This resident self-administers; observation is optional." : "Assisted self-administration."}</span></span>
        </label>
      )}

      {reasons.length > 0 && <ReasonPicker reasons={reasons} initial={mode === "HELD" && holdNote ? reasons[0] : ""} />}
      <div>
        <label className="label">Note {mode === "GIVEN" && late ? "(required: this dose is late)" : "(optional)"}</label>
        <input key={mode} name="note" className="input" defaultValue={mode === "HELD" ? holdNote : ""} required={mode === "GIVEN" && late} placeholder={mode === "REFUSED" ? "What did they say? Was the prescriber's guidance followed?" : ""} />
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>}
      <button className={`${mode === "GIVEN" ? "btn-primary" : "btn-danger"} w-full py-3 text-base sm:w-auto`} disabled={pending || (mode === "GIVEN" && (!allRights || holdHits.length > 0 || (isPrn && before === null)))} data-action="sign">
        {pending ? "Saving…" : mode === "GIVEN" ? <><Check size={18} strokeWidth={3} /> Sign as {userInitials}</> : "Save"}
      </button>
    </form>
  );
}

function Scale({ label, value, onChange }: { label: string; value: number | null; onChange: (n: number) => void }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }).map((_, n) => (
          <button
            type="button"
            key={n}
            data-scale={n}
            onClick={() => onChange(n)}
            className={`h-10 rounded-lg text-sm font-extrabold transition ${value === n ? "scale-105 text-white shadow-soft" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-400"}`}
            style={value === n ? { background: `hsl(${140 - n * 13} 45% 40%)` } : undefined}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function Field({ name, label, max, step }: { name: string; label: string; max?: number; step?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} type="number" inputMode="decimal" step={step ?? "1"} min={0} max={max} className="input" required />
    </div>
  );
}

function ReasonPicker({ reasons, initial = "" }: { reasons: string[]; initial?: string }) {
  const [val, setVal] = useState(initial);
  return (
    <div className="space-y-2">
      <label className="label">Reason</label>
      <div className="flex flex-wrap gap-1.5">
        {reasons.map((r) => (
          <button type="button" key={r} onClick={() => setVal(r)} className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${val === r ? "border-slate-800 bg-slate-800 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"}`}>
            {r}
          </button>
        ))}
        <button type="button" onClick={() => setVal("__other")} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${val === "__other" ? "border-slate-800 bg-slate-800 text-white" : "border-dashed border-slate-400 bg-white text-slate-600"}`}>Something else…</button>
      </div>
      <input type="hidden" name="reason" value={val} required />
      {val === "__other" && <input name="reasonOther" className="input" required placeholder="Describe the reason" autoFocus />}
    </div>
  );
}

export function FollowUpForm({ adminId, before }: { adminId: string; before?: number | null }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [after, setAfter] = useState<number | null>(null);
  const [pending, start] = useTransition();
  if (done) return <p className="mt-2 text-sm font-bold text-brand-700">✓ {done}</p>;
  const hasBefore = before != null;
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await recordFollowUp({ adminId, result: String(f.get("result") ?? ""), after, note: String(f.get("note") ?? "") });
          if (r.ok) setDone(r.message ?? "Recorded");
          else setError(r.error);
        });
      }}
    >
      {hasBefore ? (
        <Scale label={`How intense is it now? (it was ${before} before)`} value={after} onChange={setAfter} />
      ) : (
        <div>
          <label className="label">Did it help?</label>
          <select name="result" className="input w-auto" required defaultValue="">
            <option value="" disabled>Choose…</option>
            <option value="EFFECTIVE">Yes, it helped</option>
            <option value="PARTIAL">A little</option>
            <option value="NOT_EFFECTIVE">No</option>
          </select>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label className="label">What do you see now?</label>
          <input name="note" className="input" placeholder="e.g. Calmer, joined group, sleeping" />
        </div>
        <button className="btn-primary" disabled={pending || (hasBefore && after === null)}>Save check</button>
      </div>
      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
    </form>
  );
}

export function VoidButton({ adminId }: { adminId: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <button className="text-xs font-bold text-slate-400 hover:text-rose-600 hover:underline" onClick={() => setOpen(true)}>Entered in error?</button>;
  return (
    <form
      className="mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await voidAdministration({ adminId, reason: String(f.get("reason") ?? "") });
          if (!r.ok) setError(r.error);
        });
      }}
    >
      <input name="reason" className="input max-w-xs" placeholder="Why is this entry wrong?" required />
      <button className="btn-danger btn-sm" disabled={pending}>Strike out</button>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      {error && <p className="w-full text-xs text-rose-600">{error}</p>}
    </form>
  );
}

export function AckButton({ orderIds, label = "Got it", className = "btn-primary btn-sm" }: { orderIds: string[]; label?: string; className?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  if (done) return <span className="text-xs font-bold text-brand-700">✓ Acknowledged</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className={className}
        disabled={pending}
        data-action="ack"
        onClick={() => start(async () => { const r = await acknowledgeOrders(orderIds); if (r.ok) setDone(true); else setError(r.error); })}
      >
        <Check size={14} strokeWidth={3} /> {pending ? "Saving…" : label}
      </button>
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </span>
  );
}
