"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** A small text button that asks once, then runs a server action and refreshes. */
export function ConfirmAction({ run, label, question }: { run: () => Promise<void>; label: string; question: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" className="text-xs font-semibold text-slate-600 hover:text-rose-700 hover:underline" onClick={() => setSure(true)}>{label}</button>;
  return (
    <span className="flex items-center gap-2 text-xs">
      <span className="text-slate-700">{question}</span>
      <button type="button" className="font-bold text-rose-700 hover:underline" disabled={pending} onClick={() => start(async () => { await run(); router.refresh(); })}>Yes</button>
      <button type="button" className="font-semibold text-slate-600 hover:underline" onClick={() => setSure(false)}>No</button>
    </span>
  );
}
