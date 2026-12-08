"use client";

const PRESETS: [string, string, string][] = [["06:00", "14:00", "6 AM to 2 PM"], ["14:00", "22:00", "2 PM to 10 PM"], ["22:00", "06:00", "10 PM to 6 AM"], ["07:00", "19:00", "7 AM to 7 PM"], ["19:00", "07:00", "7 PM to 7 AM"]];

/** One tap fills in the usual shift times. */
export function ShiftPresets() {
  const set = (a: string, b: string) => {
    (document.getElementById("s-start") as HTMLInputElement).value = a;
    (document.getElementById("s-end") as HTMLInputElement).value = b;
  };
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <span className="self-center text-slate-600">Common:</span>
      {PRESETS.map(([a, b, l]) => <button key={l} type="button" className="chip text-xs" onClick={() => set(a, b)}>{l}</button>)}
    </div>
  );
}
