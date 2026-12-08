"use client";

import { useEffect, useState } from "react";

/** Live time, since there are no fixed shifts: everything is relative to "now". */
export function Clock({ tz }: { tz: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  if (!now) return <div className="h-10" />;
  return (
    <div>
      <div className="text-2xl font-semibold leading-none text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
        {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz })}
      </div>
      <div className="mt-1 text-xs text-slate-500">{now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: tz })}</div>
    </div>
  );
}
