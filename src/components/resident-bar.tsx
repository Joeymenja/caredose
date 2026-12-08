"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui";

export type ResidentBarData = { first: string; last: string; preferred?: string | null; color: string; photo?: string | null; room: string; allergies: string; codeStatus: string };

/**
 * Keeps who-you're-working-on in view: photo, name, room, allergies, code status.
 * On a page with the big resident header (id="resident-header") it appears once
 * that header scrolls away; everywhere else it is always shown.
 */
export function ResidentBar({ r }: { r: ResidentBarData }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById("resident-header");
    if (!el) { const f = requestAnimationFrame(() => setShow(true)); return () => cancelAnimationFrame(f); }
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting), { rootMargin: "-64px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const allergy = r.allergies && r.allergies !== "NKDA";
  const code = r.codeStatus !== "Full code";
  return (
    <div
      data-resident-bar
      aria-hidden={!show}
      className={`no-print sticky top-16 z-10 -mx-4 border-b border-slate-200 bg-slate-50/95 px-4 py-2 backdrop-blur transition-opacity md:-mx-8 md:px-8 ${show ? "mb-3 opacity-100" : "pointer-events-none h-0 overflow-hidden border-0 py-0 opacity-0"}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Avatar photo={r.photo} first={r.first} last={r.last} color={r.color} size={36} />
        <span className="text-base font-semibold text-slate-900">{r.preferred ? `${r.preferred} ${r.last}` : `${r.first} ${r.last}`}</span>
        <span className="text-sm text-slate-600">Room {r.room}</span>
        <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${allergy ? "bg-rose-600 text-white" : "bg-slate-200 text-slate-700"}`}>{allergy ? `Allergies: ${r.allergies}` : "No known allergies"}</span>
        <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${code ? "bg-slate-800 text-white" : "bg-slate-200 text-slate-700"}`}>{r.codeStatus}</span>
      </div>
    </div>
  );
}
