"use client";

import { useState, useTransition } from "react";
import { chartAdl } from "@/app/(app)/residents/care-actions";
import { ASSIST_LEVELS } from "@/lib/assessment";

export function AdlChart({ itemId, defaultAssist }: { itemId: string; defaultAssist?: string }) {
  const [assist, setAssist] = useState(defaultAssist ?? "");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const go = (status: string) =>
    start(async () => {
      setError(null);
      const r = await chartAdl({ itemId, status, assist: status === "DONE" ? assist || undefined : undefined, note });
      if (!r.ok) {
        setError(r.error);
        if (status === "REFUSED") setShowNote(true);
      }
    });

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={assist} onChange={(e) => setAssist(e.target.value)} aria-label="Assistance given">
          <option value="">Assist level…</option>
          {Object.entries(ASSIST_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn-primary btn-sm" disabled={pending} onClick={() => go("DONE")}>Done</button>
        <button className="btn-secondary btn-sm" disabled={pending} onClick={() => (showNote && note ? go("REFUSED") : setShowNote(true))}>Refused</button>
        <button className="btn-secondary btn-sm" disabled={pending} onClick={() => go("NOT_NEEDED")}>Not needed</button>
        <button className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => setShowNote((s) => !s)}>Note</button>
      </div>
      {showNote && <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (required for refusals), then press Refused or Done" />}
      {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
