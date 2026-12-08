"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { flushQueue, onQueueChange, readQueue } from "@/lib/client/offline-queue";
import { whoAmI } from "@/app/(app)/shell-actions";
import { CloudOff, RefreshCw } from "lucide-react";

const subscribeOnline = (cb: () => void) => { window.addEventListener("online", cb); window.addEventListener("offline", cb); return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); }; };

/** Shows when the tablet is offline or has doses waiting to sync, and sends them when it can. */
export function OfflineSync() {
  const router = useRouter();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const count = useSyncExternalStore(onQueueChange, () => readQueue().length, () => 0);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  useEffect(() => {
    if (!online || !count) return;
    let cancelled = false;
    (async () => {
      const me = await whoAmI().catch(() => null);
      const r = await flushQueue(me);
      if (cancelled) return;
      if (r.sent) { setMsg(`Synced ${r.sent} dose${r.sent > 1 ? "s" : ""} saved while offline.`); router.refresh(); }
      if (r.failed.length) setMsg(`${r.failed.length} offline entr${r.failed.length > 1 ? "ies" : "y"} couldn't sync: ${r.failed[0].error}`);
    })();
    return () => { cancelled = true; };
  }, [online, count, router]);

  if (online && !count && !msg) return null;
  return (
    <div role="status" className="no-print fixed bottom-24 left-1/2 z-40 flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-m3-sm bg-slate-800 px-4 py-3 text-sm text-slate-50 shadow-lift md:bottom-6">
      {!online ? <CloudOff size={18} /> : <RefreshCw size={18} />}
      <span>
        {!online ? `No internet. Keep passing meds: entries are saved on this tablet${count ? ` (${count} waiting)` : ""}.` : count ? `Syncing ${count} saved dose${count > 1 ? "s" : ""}…` : msg}
      </span>
      {online && msg && <button className="font-semibold text-brand-200" onClick={() => setMsg(null)}>OK</button>}
    </div>
  );
}
