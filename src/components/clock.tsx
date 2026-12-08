"use client";

import { useEffect, useState } from "react";

/** Live time, since there are no fixed shifts: everything is relative to "now". */
export function Clock({ tz, compact = false }: { tz: string; compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  if (!now) return <div className={compact ? "h-6 w-16" : "h-10"} />;
  const time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });
  if (compact) return <div className="px-2 text-sm font-medium text-slate-700 tabular-nums">{time}</div>;
  return (
    <div>
      <div className="text-2xl font-medium leading-none text-slate-900 tabular-nums">{time}</div>
      <div className="mt-1 text-xs text-slate-700">{now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: tz })}</div>
    </div>
  );
}
