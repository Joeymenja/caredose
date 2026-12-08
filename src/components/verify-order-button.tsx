"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { verifyOrder } from "@/app/(app)/residents/actions";

/** Second check of a newly entered order against the prescription or pharmacy label. */
export function VerifyOrderButton({ orderId, compact }: { orderId: string; compact?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return <button type="button" className={compact ? "btn-tonal btn-sm" : "btn-tonal"} onClick={() => setConfirm(true)}><ClipboardCheck size={16} /> Do the second check</button>;
  return (
    <div className="rounded-m3-sm bg-clay-50 p-3 text-sm">
      <p className="text-clay-900">Hold the prescription or pharmacy label next to this screen. Name, strength, dose, route, times and what it&apos;s for all match?</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn-primary btn-sm" disabled={pending} onClick={() => start(async () => { const r = await verifyOrder(orderId); if (r.ok) router.refresh(); else setError(r.error); })}>Yes, it matches</button>
        <button type="button" className="btn-text btn-sm" onClick={() => setConfirm(false)}>Something&apos;s off</button>
      </div>
      {error && <p className="mt-2 text-rose-700">{error}</p>}
      {!error && <p className="mt-2 text-xs text-slate-600">If something&apos;s off, tell whoever entered it, or use Change on the med to fix it.</p>}
    </div>
  );
}
