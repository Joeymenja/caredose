"use client";

import { createContext, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X, ShieldCheck, Eye, CloudOff, RotateCcw } from "lucide-react";
import { submitDose } from "@/lib/client/offline-queue";
import { dismissReoffer } from "@/app/(app)/pass/actions";

/**
 * The med pass for one resident, built for a BHT standing at the med cart:
 * one safety check per pass (not per pill), then "Took it" or "Didn't take" on each med.
 * "Didn't take" asks why in plain words and offers to remind whoever has the tablet to re-offer.
 */

type Ctx = { checked: boolean; setChecked: (v: boolean) => void; observed: boolean; setObserved: (v: boolean) => void; userId: string; initials: string };
const PassCtx = createContext<Ctx | null>(null);
const usePass = () => {
  const c = useContext(PassCtx);
  if (!c) throw new Error("PassProvider missing");
  return c;
};

export function PassProvider({ children, selfAdmin, userId, initials }: { children: React.ReactNode; selfAdmin: boolean; userId: string; initials: string }) {
  const [checked, setChecked] = useState(false);
  const [observed, setObserved] = useState(!selfAdmin);
  return <PassCtx.Provider value={{ checked, setChecked, observed, setObserved, userId, initials }}>{children}</PassCtx.Provider>;
}

/** The single safety check, done once when the resident comes to the window. */
export function AssistCheck({ name, photoHint }: { name: string; photoHint: boolean }) {
  const { checked, setChecked, observed, setObserved } = usePass();
  return (
    <div className={`rounded-m3-lg p-4 ${checked ? "bg-brand-50" : "bg-clay-50"}`}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" className="mt-1 size-5 accent-[var(--color-brand-700)]" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>
          <span className="flex items-center gap-1.5 font-medium text-slate-900"><ShieldCheck size={17} className={checked ? "text-brand-700" : "text-clay-700"} /> I checked it&apos;s {name}</span>
          <span className="block text-sm text-slate-600">{photoHint ? "Face matches the photo. " : ""}Each card label matches the med, dose, route and time on this screen.</span>
        </span>
      </label>
      <label className="mt-3 flex cursor-pointer items-center gap-3 border-t border-black/5 pt-3">
        <input type="checkbox" className="size-5 accent-[var(--color-brand-700)]" checked={observed} onChange={(e) => setObserved(e.target.checked)} />
        <span className="flex items-center gap-1.5 text-sm text-slate-800"><Eye size={16} /> I watched them take it</span>
      </label>
    </div>
  );
}

/** Why a dose wasn't taken, in the words staff actually use, mapped to the MAR status. */
export const NOT_TAKEN = [
  { label: "Refused", status: "REFUSED", reoffer: true },
  { label: "Asleep, wouldn't wake", status: "REFUSED", reoffer: true },
  { label: "Spit it out / cheeked it", status: "REFUSED", reoffer: false },
  { label: "Not in the building", status: "AWAY", reoffer: true },
  { label: "Out on pass or appointment", status: "AWAY", reoffer: false },
  { label: "Sick or throwing up", status: "HELD", reoffer: true },
  { label: "Held by nurse or doctor", status: "HELD", reoffer: false },
  { label: "Not in stock", status: "UNAVAILABLE", reoffer: false },
  { label: "Something else", status: "HELD", reoffer: false },
] as const;

const REOFFER = [
  { label: "In 15 min", min: 15 },
  { label: "In 30 min", min: 30 },
  { label: "In 1 hour", min: 60 },
  { label: "Don't re-offer", min: 0 },
];

type DoseProps = { orderId: string; drug: string; scheduledFor: string | null; late?: boolean; disabledReason?: string; reofferOf?: string };

export function QuickDose({ orderId, drug, scheduledFor, late, disabledReason, reofferOf }: DoseProps) {
  const { checked, observed, userId, initials } = usePass();
  const router = useRouter();
  const [open, setOpen] = useState<null | "took" | "not">(null);
  const [reason, setReason] = useState<(typeof NOT_TAKEN)[number] | null>(null);
  const [other, setOther] = useState("");
  const [reofferMin, setReofferMin] = useState(30);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ text: string; queued?: boolean } | null>(null);
  const [pending, start] = useTransition();

  if (disabledReason) return <p className="text-sm text-slate-600">{disabledReason}</p>;
  if (done)
    return (
      <div className={`flex items-center gap-3 rounded-m3-sm px-3 py-2 text-sm ${done.queued ? "bg-clay-50 text-clay-800" : "bg-brand-50 text-brand-800"}`}>
        <span className="initials">{initials}</span>
        {done.queued && <CloudOff size={16} />}
        <span className="font-medium">{done.text}</span>
      </div>
    );

  const needsNote = late && !reofferOf;

  function send(kind: "took" | "not") {
    setError(null);
    if (kind === "took" && !checked) return setError("Tick the safety check above first.");
    if (needsNote && !note.trim()) return setError("This dose is late. Add a short note on why.");
    if (kind === "not" && !reason) return setError("Pick why it wasn't taken.");
    if (kind === "not" && reason?.label === "Something else" && !other.trim()) return setError("Say what happened.");
    const why = kind === "not" ? (reason!.label === "Something else" ? other.trim() : reason!.label) : undefined;
    const reofferAt = kind === "not" && reason!.reoffer && reofferMin > 0 ? new Date(Date.now() + reofferMin * 60000).toISOString() : undefined;
    start(async () => {
      const r = await submitDose(
        {
          orderId,
          scheduledFor,
          status: kind === "took" ? "GIVEN" : reason!.status,
          reason: why,
          note: note.trim() || undefined,
          rightsChecked: kind === "took" ? checked : false,
          observed: kind === "took" ? observed : false,
          reofferAt,
          reofferOf,
        },
        { userId, label: `${drug} ${kind === "took" ? "taken" : "not taken"}` },
      );
      if (!r.ok) return setError(r.error ?? "Couldn't save");
      setDone({ text: r.queued ? r.message! : kind === "took" ? "Took it" : `Not taken: ${why}${reofferAt ? `. Re-offer ${REOFFER.find((x) => x.min === reofferMin)?.label.toLowerCase()}` : ""}`, queued: r.queued });
      if (!r.queued) router.refresh();
    });
  }

  return (
    <div>
      <div role="group" aria-label={`Record ${drug}`} className="inline-flex overflow-hidden rounded-full border border-slate-400">
        <button type="button" aria-pressed={open === "took"} onClick={() => { setOpen("took"); if (!needsNote) send("took"); }} disabled={pending} className={`flex min-h-12 items-center gap-1.5 px-5 text-sm font-medium ${open === "took" ? "bg-brand-100 text-brand-900" : "text-slate-800 hover:bg-slate-100"}`}>
          <Check size={18} /> Took it
        </button>
        <button type="button" aria-pressed={open === "not"} onClick={() => setOpen("not")} disabled={pending} className={`flex min-h-12 items-center gap-1.5 border-l border-slate-400 px-5 text-sm font-medium ${open === "not" ? "bg-clay-100 text-clay-900" : "text-slate-800 hover:bg-slate-100"}`}>
          <X size={18} /> Didn&apos;t take
        </button>
      </div>

      {open === "not" && (
        <div className="mt-3 rounded-m3-md bg-slate-100 p-4">
          <div className="text-sm font-medium text-slate-800">Why?</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {NOT_TAKEN.map((r) => (
              <button key={r.label} type="button" onClick={() => setReason(r)} className={`chip ${reason?.label === r.label ? "chip-on" : ""}`}>{r.label}</button>
            ))}
          </div>
          {reason?.label === "Something else" && <input className="input mt-3" placeholder="What happened?" value={other} onChange={(e) => setOther(e.target.value)} />}
          {reason?.reoffer && (
            <>
              <div className="mt-4 text-sm font-medium text-slate-800">Offer it again?</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {REOFFER.map((x) => (
                  <button key={x.label} type="button" onClick={() => setReofferMin(x.min)} className={`chip ${reofferMin === x.min ? "chip-on" : ""}`}>{x.label}</button>
                ))}
              </div>
              {reofferMin > 0 && <p className="mt-1.5 text-xs text-slate-600">Whoever has the tablet then will see a reminder.</p>}
            </>
          )}
          <input className="input mt-3" placeholder={needsNote ? "Why is it late? (required)" : "Note (optional)"} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-primary" disabled={pending} onClick={() => send("not")}>{pending ? "Saving…" : "Save"}</button>
            <button type="button" className="btn-text" onClick={() => { setOpen(null); setError(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {open === "took" && needsNote && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input className="input max-w-md flex-1" placeholder="It's late. Why? (required)" value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          <button type="button" className="btn-primary" disabled={pending} onClick={() => send("took")}>{pending ? "Saving…" : "Save"}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-medium text-rose-700">{error}</p>}
    </div>
  );
}

/** One tap for the whole cup, when every due med was taken and watched. */
export function TookAll({ items }: { items: { orderId: string; drug: string; scheduledFor: string }[] }) {
  const { checked, observed, userId } = usePass();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (items.length < 2) return null;
  return (
    <div>
      <button
        type="button"
        className="btn-tonal"
        disabled={pending}
        onClick={() => {
          if (!checked) return setMsg("Tick the safety check first.");
          setMsg(null);
          start(async () => {
            let ok = 0, queued = 0;
            const errors: string[] = [];
            for (const i of items) {
              const r = await submitDose({ orderId: i.orderId, scheduledFor: i.scheduledFor, status: "GIVEN", rightsChecked: true, observed }, { userId, label: `${i.drug} taken` });
              if (!r.ok) errors.push(`${i.drug}: ${r.error}`);
              else if (r.queued) queued++;
              else ok++;
            }
            setMsg(errors.length ? errors.join(" · ") : queued ? `Saved ${queued} on this tablet. They'll sync when the internet is back.` : `Signed ${ok}.`);
            router.refresh();
          });
        }}
      >
        <Check size={18} /> {pending ? "Saving…" : `Took all ${items.length}${observed ? ", I watched" : ""}`}
      </button>
      {msg && <p role="status" className="mt-2 text-sm text-slate-700">{msg}</p>}
    </div>
  );
}

/** Close a re-offer reminder without giving (e.g. still refusing, now out on pass). */
export function DismissReoffer({ adminId }: { adminId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) return <button type="button" className="btn-text btn-sm" onClick={() => setOpen(true)}><RotateCcw size={15} /> Don&apos;t re-offer</button>;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input className="input max-w-sm flex-1" placeholder="Why not? e.g. still refusing" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      <button type="button" className="btn-secondary btn-sm" disabled={pending} onClick={() => start(async () => { const r = await dismissReoffer({ adminId, reason }); if (r.ok) router.refresh(); else setError(r.error); })}>Close it</button>
      {error && <span className="text-sm text-rose-700">{error}</span>}
    </div>
  );
}
