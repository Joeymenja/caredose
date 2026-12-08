"use client";

import { useState, useTransition } from "react";
import { recordInjection } from "@/app/(app)/pass/actions";

const SITES = ["Left deltoid", "Right deltoid", "Left gluteal", "Right gluteal", "Left thigh", "Right thigh"];

export function InjectionForm({ orderId, lastSite, defaultPlace }: { orderId: string; lastSite?: string | null; defaultPlace?: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"GIVEN" | "REFUSED" | "UNAVAILABLE">("GIVEN");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const suggested = lastSite ? SITES.find((s) => s.split(" ")[1] === lastSite.split(" ")[1] && s !== lastSite) : undefined;
  if (msg) return <p className="text-sm font-bold text-brand-700">✓ {msg}</p>;
  if (!open) return <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>Record injection</button>;
  return (
    <form
      className="mt-3 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await recordInjection({ orderId, status, givenOn: String(f.get("givenOn")), site: String(f.get("site") ?? ""), givenAt: String(f.get("givenAt") ?? ""), note: String(f.get("note") ?? "") });
          if (r.ok) setMsg(r.message ?? "Saved"); else setError(r.error);
        });
      }}
    >
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        {(["GIVEN", "REFUSED", "UNAVAILABLE"] as const).map((s) => (
          <button type="button" key={s} onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${status === s ? "border-slate-800 bg-slate-800 text-white" : "border-slate-300 bg-white"}`}>
            {s === "GIVEN" ? "Given" : s === "REFUSED" ? "Refused" : "Missed / not available"}
          </button>
        ))}
      </div>
      <div><label className="label">Date</label><input type="date" name="givenOn" className="input" defaultValue={new Date().toLocaleDateString("en-CA")} required /></div>
      {status === "GIVEN" && (
        <div>
          <label className="label">Site {suggested && <span className="font-normal text-slate-500">(rotate: last was {lastSite})</span>}</label>
          <select name="site" className="input" defaultValue={suggested ?? ""} required>
            <option value="" disabled>Choose…</option>
            {SITES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      )}
      <div><label className="label">Where / by whom</label><input name="givenAt" className="input" defaultValue={defaultPlace} placeholder="e.g. Valley Clinic, nurse J. Ortiz" /></div>
      <div><label className="label">Note {status !== "GIVEN" && "(required)"}</label><input name="note" className="input" required={status !== "GIVEN"} /></div>
      {error && <p className="text-sm font-semibold text-rose-600 sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
