"use client";

import { useEffect, useRef, useState } from "react";
import { ScanLine, CircleCheck, OctagonAlert, X } from "lucide-react";
import { ndcFromBarcode, sameNdc } from "@/lib/ndc";

type Order = { id: string; drug: string; ndc: string | null };
type Result = { ok: true; drug: string } | { ok: false; msg: string };

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
declare global {
  interface Window { BarcodeDetector?: new (opts?: { formats: string[] }) => Detector }
}

/**
 * Scan a med card or bottle before giving: says whether it matches a med on this resident's list.
 * Uses the tablet camera where the browser supports it (Chrome on Android, Edge), or a USB /
 * Bluetooth scanner, which types into the box like a keyboard.
 */
export function CardScanner({ orders, name }: { orders: Order[]; name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const withNdc = orders.filter((o) => o.ndc);

  function check(raw: string) {
    const ndc = ndcFromBarcode(raw);
    if (!ndc) return setResult({ ok: false, msg: "Couldn't read a drug code from that barcode." });
    const hit = withNdc.find((o) => sameNdc(o.ndc!, ndc));
    setResult(hit ? { ok: true, drug: hit.drug } : { ok: false, msg: `This card isn't on ${name}'s med list. Stop and check it before giving.` });
  }

  useEffect(() => {
    if (!open || !window.BarcodeDetector || !navigator.mediaDevices) return;
    let stream: MediaStream | null = null;
    let stop = false;
    const det = new window.BarcodeDetector({ formats: ["upc_a", "ean_13", "data_matrix", "code_128"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        while (!stop) {
          const codes = await det.detect(video.current).catch(() => []);
          if (codes[0]) { check(codes[0].rawValue); break; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch { /* camera refused: the typed box still works */ }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (withNdc.length === 0) return null;
  if (!open) return <button type="button" className="btn-secondary btn-sm" onClick={() => { setOpen(true); setResult(null); }}><ScanLine size={16} /> Scan a med card</button>;
  return (
    <div className="rounded-m3-md bg-slate-100 p-4">
      <div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">Scan the barcode on the card or bottle</span><button type="button" className="btn-text btn-sm" onClick={() => setOpen(false)} aria-label="Close scanner"><X size={16} /></button></div>
      {typeof window !== "undefined" && window.BarcodeDetector && <video ref={video} className="mb-2 aspect-video w-full max-w-sm rounded-m3-sm bg-black object-cover" muted playsInline />}
      <form onSubmit={(e) => { e.preventDefault(); check(typed); setTyped(""); }}>
        <input className="input max-w-sm" placeholder="Or scan with a handheld scanner / type the code" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus inputMode="numeric" aria-label="Barcode" />
      </form>
      {result && (
        <div role="status" className={`mt-3 flex items-start gap-2 rounded-m3-sm p-3 text-sm ${result.ok ? "bg-brand-50 text-brand-900" : "bg-rose-50 text-rose-900"}`}>
          {result.ok ? <CircleCheck size={18} className="shrink-0" /> : <OctagonAlert size={18} className="shrink-0" />}
          <span>{result.ok ? <>Match: <b className="font-medium">{result.drug}</b></> : result.msg}</span>
        </div>
      )}
    </div>
  );
}
