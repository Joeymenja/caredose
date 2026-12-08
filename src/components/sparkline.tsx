/** Tiny trend line for a vital sign. Points are oldest → newest. */
export function Sparkline({ label, unit, points, low, high }: { label: string; unit: string; points: { t: Date; v: number }[]; low?: number; high?: number }) {
  const W = 260, H = 60, P = 6;
  if (points.length === 0) return null;
  const vs = points.map((p) => p.v);
  const min = Math.min(...vs, low ?? Infinity), max = Math.max(...vs, high ?? -Infinity);
  const span = max - min || 1;
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(points.length - 1, 1);
  const y = (v: number) => H - P - ((v - min) * (H - 2 * P)) / span;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const last = points[points.length - 1].v;
  const out = (low != null && last < low) || (high != null && last > high);
  return (
    <div className="card p-3">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className={`text-lg font-bold ${out ? "text-rose-600" : "text-slate-900"}`}>{last}<span className="ml-0.5 text-xs font-normal text-slate-500">{unit}</span></span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-14 w-full" role="img" aria-label={`${label} trend, latest ${last} ${unit}`}>
        {low != null && high != null && <rect x={0} y={y(high)} width={W} height={Math.max(y(low) - y(high), 0)} fill="#d5f2ea" opacity={0.6} />}
        <path d={d} fill="none" stroke="#0e8a71" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(points.length - 1)} cy={y(last)} r={3.5} fill={out ? "#e11d48" : "#0e8a71"} />
      </svg>
      <div className="text-[11px] text-slate-500">{points.length} readings · normal band shaded</div>
    </div>
  );
}
