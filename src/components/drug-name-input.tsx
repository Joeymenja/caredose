"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";

type Hit = { rxcui: string; name: string };

/** Drug name with suggestions from RxNorm. Typing a name that isn't in the list still works. */
export function DrugNameInput({ defaultName, defaultRxcui }: { defaultName?: string; defaultRxcui?: string | null }) {
  const [name, setName] = useState(defaultName ?? "");
  const [rxcui, setRxcui] = useState(defaultRxcui ?? "");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function onType(v: string) {
    setName(v);
    setRxcui("");
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 3) { setHits([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/drugs?q=${encodeURIComponent(v)}`);
        const j = (await r.json()) as { hits?: Hit[] };
        setHits(j.hits ?? []);
        setOpen(true);
      } catch { setHits([]); }
    }, 300);
  }

  return (
    <div className="relative">
      <label className="label" htmlFor="drugName">Drug / treatment name</label>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input id="drugName" name="drugName" className="input pl-9" value={name} onChange={(e) => onType(e.target.value)} onFocus={() => hits.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} required autoComplete="off" placeholder="Start typing, e.g. sertraline" />
      </div>
      <input type="hidden" name="rxcui" value={rxcui} />
      {rxcui && <div className="mt-1 text-xs text-brand-800">Matched in RxNorm ({rxcui})</div>}
      {open && hits.length > 0 && (
        <ul role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-m3-sm bg-paper py-1 shadow-lift">
          {hits.map((h) => (
            <li key={h.rxcui}>
              <button type="button" role="option" aria-selected={h.rxcui === rxcui} className="block w-full px-4 py-2.5 text-left text-sm hover:bg-slate-100" onMouseDown={(e) => e.preventDefault()} onClick={() => { setName(h.name); setRxcui(h.rxcui); setOpen(false); }}>
                {h.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
