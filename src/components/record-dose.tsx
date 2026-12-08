"use client";

import { useState, useTransition } from "react";
import { recordAdministration, recordFollowUp, voidAdministration } from "@/app/(app)/pass/actions";

const REASONS: Record<string, string[]> = {
  REFUSED: ["Resident declined", "Declined, re-approached and declined again", "Spit out / unable to swallow", "Sleeping, would not wake"],
  HELD: ["Hold parameter met (vitals)", "Nurse / physician instructed hold", "Resident NPO for procedure", "Resident ill / vomiting"],
  AWAY: ["Out with family", "Hospital / ER", "Appointment", "Leave of absence"],
  UNAVAILABLE: ["Not delivered by pharmacy", "Out of stock", "Damaged / dropped"],
};

type Props = {
  orderId: string;
  scheduledFor?: string | null;
  isPrn: boolean;
  requiredVitals: string;
  canGive: boolean;
  late?: boolean;
  disabled?: boolean;
};

export function RecordDose({ orderId, scheduledFor, isPrn, requiredVitals, canGive, late, disabled }: Props) {
  const [mode, setMode] = useState<null | "GIVEN" | "REFUSED" | "HELD" | "AWAY" | "UNAVAILABLE">(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const need = requiredVitals.split(",").filter(Boolean);

  if (!canGive) return null;
  if (done) return <p className="text-sm font-semibold text-emerald-700">✓ {done}</p>;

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
        vitals: { bpSys: v("bpSys"), bpDia: v("bpDia"), pulse: v("pulse"), bg: v("bg"), pain: v("pain"), temp: v("temp"), spo2: v("spo2") } as never,
      });
      if (res.ok) setDone(res.message ?? "Saved");
      else setError(res.error);
    });
  }

  if (!mode) {
    return (
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={disabled} onClick={() => setMode("GIVEN")}>
          {isPrn ? "Give PRN" : "Give"}
        </button>
        {!isPrn && (
          <>
            <button className="btn-secondary" onClick={() => setMode("REFUSED")}>Refused</button>
            <button className="btn-secondary" onClick={() => setMode("HELD")}>Hold</button>
            <select
              className="input w-auto"
              value=""
              onChange={(e) => setMode(e.target.value as "AWAY" | "UNAVAILABLE")}
              aria-label="Other outcome"
            >
              <option value="" disabled>Other…</option>
              <option value="AWAY">Resident away</option>
              <option value="UNAVAILABLE">Med unavailable</option>
            </select>
          </>
        )}
      </div>
    );
  }

  const reasons = mode === "GIVEN" ? [] : REASONS[mode];
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }} className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="text-sm font-bold">
        {{ GIVEN: isPrn ? "Give PRN dose" : "Give dose", REFUSED: "Record refusal", HELD: "Record hold", AWAY: "Resident away", UNAVAILABLE: "Med unavailable" }[mode]}
      </div>
      {mode === "GIVEN" && need.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {need.includes("BP") && (
            <>
              <Field name="bpSys" label="BP systolic" />
              <Field name="bpDia" label="BP diastolic" />
            </>
          )}
          {need.includes("PULSE") && <Field name="pulse" label="Pulse" />}
          {need.includes("BG") && <Field name="bg" label="Blood sugar" />}
          {need.includes("PAIN") && <Field name="pain" label="Pain 0-10" max={10} />}
          {need.includes("TEMP") && <Field name="temp" label="Temp °F" step="0.1" />}
          {need.includes("SPO2") && <Field name="spo2" label="SpO2 %" max={100} />}
        </div>
      )}
      {mode === "GIVEN" && isPrn && (
        <div>
          <label className="label">Reason for PRN</label>
          <input name="reason" className="input" required placeholder="e.g. Headache, pain 6/10 in lower back" />
        </div>
      )}
      {reasons.length > 0 && <ReasonPicker reasons={reasons} />}
      <div>
        <label className="label">Note {mode === "GIVEN" && late ? "(required: dose is late)" : "(optional)"}</label>
        <input name="note" className="input" required={mode === "GIVEN" && late} />
      </div>
      {error && <p className="text-sm font-semibold text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <button className={mode === "GIVEN" ? "btn-primary" : "btn-danger"} disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn-secondary" onClick={() => { setMode(null); setError(null); }}>Cancel</button>
      </div>
    </form>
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

function ReasonPicker({ reasons }: { reasons: string[] }) {
  const [val, setVal] = useState("");
  return (
    <div className="space-y-2">
      <label className="label">Reason</label>
      <select name="reason" className="input" required value={val} onChange={(e) => setVal(e.target.value)}>
        <option value="" disabled>Choose a reason…</option>
        {reasons.map((r) => <option key={r}>{r}</option>)}
        <option value="__other">Other (describe)</option>
      </select>
      {val === "__other" && <input name="reasonOther" className="input" required placeholder="Describe the reason" />}
    </div>
  );
}

export function FollowUpForm({ adminId }: { adminId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return <p className="text-sm font-semibold text-emerald-700">✓ Follow-up recorded</p>;
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await recordFollowUp({ adminId, result: String(f.get("result")), note: String(f.get("note") ?? "") });
          if (r.ok) setDone(true);
          else setError(r.error);
        });
      }}
    >
      <div>
        <label className="label">Was it effective?</label>
        <select name="result" className="input w-auto" required defaultValue="">
          <option value="" disabled>Choose…</option>
          <option value="EFFECTIVE">Effective</option>
          <option value="PARTIAL">Partly effective</option>
          <option value="NOT_EFFECTIVE">Not effective</option>
        </select>
      </div>
      <div className="min-w-48 flex-1">
        <label className="label">Note</label>
        <input name="note" className="input" placeholder="e.g. Pain now 2/10, resting" />
      </div>
      <button className="btn-primary" disabled={pending}>Save</button>
      {error && <p className="w-full text-sm text-rose-600">{error}</p>}
    </form>
  );
}

export function VoidButton({ adminId }: { adminId: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <button className="text-xs font-semibold text-slate-500 hover:text-rose-600 hover:underline" onClick={() => setOpen(true)}>Entered in error?</button>;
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
