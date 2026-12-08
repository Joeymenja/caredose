"use client";

import { useEffect, useState, useTransition } from "react";
import { pinLogin } from "./actions";

type Staff = { id: string; name: string; initials: string; role: string; hasPin: boolean; locked: boolean };

const TINTS = ["#2f7358", "#b65d37", "#5b6fa8", "#8a5a9e", "#3f7f8c", "#a3772c", "#6b7d3a", "#9c4f5f"];

export function StaffPicker({ staff }: { staff: Staff[] }) {
  const [who, setWho] = useState<Staff | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function press(d: string) {
    if (pending) return;
    setError(null);
    setPin((p) => (p.length < 6 ? p + d : p));
  }
  function submit(p = pin) {
    if (!who || p.length < 4) return;
    start(async () => {
      const res = await pinLogin(who.id, p);
      if (res?.error) {
        setError(res.error);
        setPin("");
      }
    });
  }

  useEffect(() => {
    if (!who) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") submit();
      else if (e.key === "Escape") { setWho(null); setPin(""); setError(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!who)
    return (
      <div>
        <h1 className="mb-4 text-center text-2xl font-semibold">Who&apos;s signing in?</h1>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {staff.map((s, i) => (
            <button
              key={s.id}
              type="button"
              data-staff={s.name}
              onClick={() => { setWho(s); setPin(""); setError(null); }}
              className="card group flex flex-col items-center gap-2 p-5 text-center transition hover:-translate-y-0.5 hover:shadow-lift"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-extrabold text-white shadow-soft" style={{ background: TINTS[i % TINTS.length] }}>
                {s.initials}
              </span>
              <span className="text-sm font-bold leading-tight text-slate-900">{s.name}</span>
              <span className="text-xs text-slate-500">{s.locked ? "Locked" : s.role}</span>
            </button>
          ))}
        </div>
        <a href="/login?pw=1" className="mt-6 block text-center text-sm font-bold text-brand-700 hover:underline">Not listed? Sign in with a password</a>
      </div>
    );

  const idx = staff.findIndex((s) => s.id === who.id);
  return (
    <div className="card mx-auto max-w-sm p-7 text-center">
      <button type="button" onClick={() => { setWho(null); setPin(""); setError(null); }} className="mb-4 text-xs font-bold text-brand-700 hover:underline">
        ← Not you?
      </button>
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-xl font-extrabold text-white" style={{ background: TINTS[idx % TINTS.length] }}>
        {who.initials}
      </span>
      <div className="mt-2 text-lg font-bold">{who.name}</div>
      {!who.hasPin ? (
        <p className="mt-4 text-sm text-slate-600">
          You haven&apos;t set a PIN yet. <a className="font-bold text-brand-700 underline" href="/login?pw=1">Sign in with your password</a> once and you&apos;ll be asked to choose one.
        </p>
      ) : (
        <>
          <div className="my-5 flex justify-center gap-3" aria-label={`${pin.length} digits entered`}>
            {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
              <span key={i} className={`h-3.5 w-3.5 rounded-full transition ${i < pin.length ? "scale-110 bg-brand-600" : "bg-slate-200"}`} />
            ))}
          </div>
          {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>}
          <div className="grid grid-cols-3 gap-2.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <PadKey key={d} onClick={() => press(d)}>{d}</PadKey>
            ))}
            <PadKey onClick={() => setPin((p) => p.slice(0, -1))} subtle label="Delete">⌫</PadKey>
            <PadKey onClick={() => press("0")}>0</PadKey>
            <PadKey onClick={() => submit()} primary disabled={pin.length < 4 || pending} label="Sign in">
              {pending ? "…" : "→"}
            </PadKey>
          </div>
        </>
      )}
    </div>
  );
}

function PadKey({ children, onClick, primary, subtle, disabled, label }: { children: React.ReactNode; onClick: () => void; primary?: boolean; subtle?: boolean; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`h-16 rounded-2xl text-2xl font-bold transition active:scale-95 disabled:opacity-40 ${
        primary ? "bg-brand-600 text-white hover:bg-brand-700" : subtle ? "bg-slate-100 text-slate-600 hover:bg-slate-200" : "border border-slate-200 bg-white text-slate-900 shadow-soft hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}
