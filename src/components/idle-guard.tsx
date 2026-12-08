"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { heartbeat, lockAndSwitch } from "@/app/login/actions";

/**
 * Shared devices get walked away from. After `minutes` without a tap or keypress,
 * show a short countdown, then sign out. While someone is active, keep the server session alive.
 */
export function IdleGuard({ minutes }: { minutes: number }) {
  const last = useRef(0);
  const lastBeat = useRef(0);
  const [warn, setWarn] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    last.current = Date.now();
    lastBeat.current = Date.now();
    const bump = () => {
      last.current = Date.now();
      setWarn(null);
      if (Date.now() - lastBeat.current > 3 * 60_000) {
        lastBeat.current = Date.now();
        heartbeat().then((ok) => { if (!ok) router.push("/login?idle=1"); }).catch(() => {});
      }
    };
    const evs = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      const idle = Date.now() - last.current;
      const limit = minutes * 60_000;
      if (idle >= limit) {
        clearInterval(t);
        lockAndSwitch("idle");
      } else if (idle >= limit - 60_000) setWarn(Math.ceil((limit - idle) / 1000));
    }, 1000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(t);
    };
  }, [minutes, router]);

  if (warn === null) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-6 backdrop-blur-sm">
      <div className="card max-w-sm p-6 text-center animate-rise">
        <div className="eyebrow">Still there?</div>
        <div className="my-2 font-display text-5xl font-semibold text-brand-700" style={{ fontFamily: "var(--font-display)" }}>{warn}</div>
        <p className="text-sm text-slate-600">You&apos;ll be signed out to protect resident records. Tap anywhere to keep working.</p>
        <button type="button" className="btn-primary mt-4 w-full">I&apos;m here</button>
      </div>
    </div>
  );
}
