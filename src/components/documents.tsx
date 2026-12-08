"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, FileText, Image as ImageIcon, Upload } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { uploadDocument, archiveDocument } from "@/app/(app)/documents/actions";
import { DOC_CATEGORIES } from "@/lib/documents";

/** Upload a scan or photo into a resident's record or a staff file. */
export function DocumentUpload({ residentId, staffId, staffMode }: { residentId?: string; staffId?: string; staffMode?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return <button type="button" className="btn-primary" onClick={() => setOpen(true)}><Upload size={16} /> Upload a document</button>;
  const cats = Object.entries(DOC_CATEGORIES).filter(([k]) => (staffMode ? ["CERTIFICATE", "ID", "AGREEMENT", "MEDICAL", "OTHER"] : Object.keys(DOC_CATEGORIES)).includes(k));
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-medium">Upload a document</h2>
        <button type="button" className="btn-text btn-sm" onClick={() => setOpen(false)}>Close</button>
      </div>
      <ActionForm action={uploadDocument} submitLabel="Save to file">
        {residentId && <input type="hidden" name="residentId" value={residentId} />}
        {staffId && <input type="hidden" name="staffId" value={staffId} />}
        <div>
          <label className="label" htmlFor="doc-file">File (PDF or photo, up to 10 MB)</label>
          <input id="doc-file" name="file" type="file" accept="application/pdf,image/*" capture="environment" required className="input py-2" />
          <p className="mt-1 text-xs text-slate-600">On a tablet you can take a photo of the paper right here.</p>
        </div>
        <div>
          <span className="label">What is it?</span>
          <div className="flex flex-wrap gap-2">
            {cats.map(([k, label], i) => (
              <label key={k} className="chip cursor-pointer has-[:checked]:chip-on">
                <input type="radio" name="category" value={k} defaultChecked={i === 0} className="sr-only" /> {label}
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label className="label" htmlFor="doc-title">Name it</label>
            <input id="doc-title" name="title" className="input" placeholder={staffMode ? "e.g. CPR card" : "e.g. Consent to treatment"} />
          </div>
          <div>
            <label className="label" htmlFor="doc-signed">{staffMode ? "Issued on" : "Signed on"} (optional)</label>
            <input id="doc-signed" name="signedOn" type="date" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="doc-exp">Expires on (optional)</label>
            <input id="doc-exp" name="expiresAt" type="date" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="doc-note">Note (optional)</label>
            <input id="doc-note" name="note" className="input" />
          </div>
        </div>
      </ActionForm>
    </div>
  );
}

export function DocIcon({ mime }: { mime: string }) {
  return mime.startsWith("image/") ? <ImageIcon size={20} className="text-slate-600" /> : <FileText size={20} className="text-slate-600" />;
}

export function ArchiveDocButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" className="btn-text btn-sm" onClick={() => setSure(true)}><Archive size={14} /> Archive</button>;
  return (
    <span className="flex items-center gap-1 text-xs">
      <span className="text-slate-600">Archive it? It stays in the record history.</span>
      <button type="button" className="btn-text btn-sm" disabled={pending} onClick={() => start(async () => { await archiveDocument(id); router.refresh(); })}>Yes</button>
      <button type="button" className="btn-text btn-sm" onClick={() => setSure(false)}>No</button>
    </span>
  );
}
