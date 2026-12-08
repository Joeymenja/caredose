import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { submitForm } from "../actions";
import { parseFields, type FormField } from "@/lib/forms";
import { ArrowLeft } from "lucide-react";

export default async function FillForm({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ resident?: string }> }) {
  const user = await requireUser("notes");
  const { id } = await params;
  const sp = await searchParams;
  const t = await db.formTemplate.findUnique({ where: { id } });
  if (!t || !t.active) notFound();
  const home = await getActiveHome(user);
  if (!home) notFound();
  const fields = parseFields(t.fields);
  const residents = t.appliesTo === "RESIDENT" ? await db.resident.findMany({ where: { homeId: home.id, status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } }) : [];

  return (
    <>
      <Link href={`/forms${sp.resident ? `?resident=${sp.resident}` : ""}`} className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> Forms</Link>
      <PageHeader eyebrow={home.name} title={t.name} subtitle={t.description || undefined} />
      <div className="card max-w-3xl p-5">
        <ActionForm action={submitForm} submitLabel="File it">
          <input type="hidden" name="templateId" value={t.id} />
          <input type="hidden" name="homeId" value={home.id} />
          {t.appliesTo === "RESIDENT" && (
            <div>
              <label className="label" htmlFor="f-res">Resident</label>
              <select id="f-res" name="residentId" className="input" required defaultValue={sp.resident ?? ""}>
                <option value="" disabled>Choose…</option>
                {residents.map((r) => <option key={r.id} value={r.id}>{residentName(r)}, room {r.room}</option>)}
              </select>
            </div>
          )}
          {fields.map((f, i) => <Field key={f.id} f={f} n={i + 1} />)}
          <p className="text-xs text-slate-600">Filed under your name ({user.name}) with today&apos;s date and time.</p>
        </ActionForm>
      </div>
    </>
  );
}

function Field({ f, n }: { f: FormField; n: number }) {
  const name = `f_${f.id}`;
  const label = <span className="label">{n}. {f.label}{f.required && <span className="text-rose-700"> *</span>}</span>;
  if (f.type === "yesno" || f.type === "choice") {
    const opts = f.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (f.options ?? []).map((o) => [o, o]);
    return (
      <fieldset>
        <legend>{label}</legend>
        <div className="flex flex-wrap gap-2">
          {opts.map(([v, l]) => <label key={v} className="chip cursor-pointer has-[:checked]:chip-on"><input type="radio" name={name} value={v} required={f.required} className="sr-only" /> {l}</label>)}
        </div>
      </fieldset>
    );
  }
  if (f.type === "check")
    return (
      <fieldset>
        <legend>{label}</legend>
        <div className="space-y-1.5">
          {(f.options ?? []).map((o) => <label key={o} className="flex min-h-10 items-center gap-2.5 text-[15px]"><input type="checkbox" name={name} value={o} className="h-5 w-5 accent-brand-600" /> {o}</label>)}
        </div>
      </fieldset>
    );
  const id = `fld-${f.id}`;
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {f.type === "long" ? <textarea id={id} name={name} rows={3} className="input" required={f.required} />
        : <input id={id} name={name} className={`input ${f.type === "signature" ? "font-[cursive] text-lg" : ""}`} required={f.required}
            type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "time" ? "time" : "text"} step={f.type === "number" ? "any" : undefined}
            placeholder={f.type === "signature" ? "Type your full name to sign" : undefined} />}
    </div>
  );
}
