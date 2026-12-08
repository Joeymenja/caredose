"use client";

import { useTransition } from "react";
import { switchHome } from "@/app/(app)/shell-actions";

type H = { id: string; name: string; type: string; color: string };

export function HomeSwitcher({ homes, activeId, typeLabels }: { homes: H[]; activeId?: string; typeLabels: Record<string, string> }) {
  const [pending, start] = useTransition();
  const active = homes.find((h) => h.id === activeId);
  if (homes.length <= 1)
    return active ? (
      <div className="rounded-2xl border border-slate-200 bg-paper px-3 py-2.5">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><Dot color={active.color} />{active.name}</div>
        <div className="mt-0.5 text-[11px] text-slate-500">{typeLabels[active.type]}</div>
      </div>
    ) : null;
  return (
    <label className={`block rounded-2xl border border-slate-200 bg-paper px-3 py-2 transition ${pending ? "opacity-60" : ""}`}>
      <span className="eyebrow">Home</span>
      <div className="flex items-center gap-2">
        {active && <Dot color={active.color} />}
        <select
          aria-label="Switch home"
          className="w-full cursor-pointer bg-transparent py-0.5 text-sm font-extrabold text-slate-900 outline-none"
          value={activeId}
          onChange={(e) => start(() => switchHome(e.target.value))}
        >
          {homes.map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>
      </div>
      {active && <div className="text-[11px] text-slate-500">{typeLabels[active.type]}</div>}
    </label>
  );
}

function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}
