"use client";

import { useRef, useState, useTransition } from "react";
import { setResidentPhoto } from "@/app/(app)/residents/actions";

/** Picks or takes a photo, shrinks it to 320px in the browser, and saves it on the resident. */
export function PhotoUpload({ residentId, hasPhoto }: { residentId: string; hasPhoto: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function onFile(file: File) {
    setError(null);
    const img = await createImageBitmap(file);
    const size = 320;
    const scale = Math.max(size / img.width, size / img.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, (size - img.width * scale) / 2, (size - img.height * scale) / 2, img.width * scale, img.height * scale);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    start(async () => {
      const r = await setResidentPhoto(residentId, dataUrl);
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <button type="button" className="btn-secondary btn-sm" disabled={pending} onClick={() => input.current?.click()}>
        {pending ? "Saving…" : hasPhoto ? "Change photo" : "Add photo"}
      </button>
      {hasPhoto && (
        <button type="button" className="text-xs font-semibold text-slate-500 hover:text-rose-600" disabled={pending} onClick={() => start(async () => { await setResidentPhoto(residentId, null); })}>
          Remove
        </button>
      )}
      {error && <span className="text-xs text-rose-600">{error}</span>}
    </div>
  );
}
