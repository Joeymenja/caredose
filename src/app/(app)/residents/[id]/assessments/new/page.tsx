import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { DOMAINS, ASSESSMENT_TYPES, CARE_LEVELS } from "@/lib/assessment";
import { saveAssessment } from "../../../care-actions";

export default async function NewAssessment({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("manageResidents");
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const last = await db.assessment.findFirst({ where: { residentId: id }, orderBy: { createdAt: "desc" } });
  const prev: Record<string, number> = last ? JSON.parse(last.answers) : {};
  return (
    <>
      <PageHeader title="Care needs assessment" subtitle={`${residentName(r)} · saving builds a new care plan from these scores`} />
      <div className="card p-6">
        <ActionForm action={saveAssessment} submitLabel="Save assessment and build care plan" className="space-y-6">
          <input type="hidden" name="residentId" value={id} />
          <div className="max-w-xs">
            <label className="label">Assessment type</label>
            <select name="type" className="input" defaultValue={last ? "QUARTERLY" : "ADMISSION"}>
              {Object.entries(ASSESSMENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {last && <p className="text-sm text-slate-500">Pre-filled from the last assessment. Change anything that&apos;s different now.</p>}
          {DOMAINS.map((d) => (
            <fieldset key={d.key} className="rounded-lg border border-slate-200 p-3">
              <legend className="px-1 text-sm font-bold">{d.label}</legend>
              <div className="grid gap-2 sm:grid-cols-4">
                {d.levels.map((lv, i) => (
                  <label key={i} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                    <input type="radio" name={`d_${d.key}`} value={i} defaultChecked={(prev[d.key] ?? -1) === i} required className="mt-0.5" />
                    <span><span className="font-semibold">{i}</span> · {lv}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div>
            <label className="label">Notes</label>
            <textarea name="notes" rows={3} className="input" placeholder="Anything that isn't captured above" />
          </div>
          <p className="text-xs text-slate-500">Care levels by total score: {CARE_LEVELS.map((l) => `${l.min}+ = ${l.level}`).join(", ")}.</p>
        </ActionForm>
      </div>
    </>
  );
}
