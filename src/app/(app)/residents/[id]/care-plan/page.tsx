import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Empty, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { DOMAINS, ASSESSMENT_TYPES, FREQ_LABELS, careLevelLabel } from "@/lib/assessment";
import { SHIFTS, fmtDate, fmtDateTime } from "@/lib/schedule";
import { saveCarePlanItem, endCarePlanItem } from "../../care-actions";
import { PrintButton } from "@/components/print-button";

const domainLabel = (k: string) => DOMAINS.find((d) => d.key === k)?.label ?? k;

export default async function CarePlan({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const [items, assessments] = await Promise.all([
    db.carePlanItem.findMany({ where: { residentId: id, active: true }, orderBy: { createdAt: "asc" } }),
    db.assessment.findMany({ where: { residentId: id }, include: { user: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const manage = can(user.role, "manageResidents") && r.status !== "DISCHARGED";
  const latest = assessments[0];
  const due = latest ? new Date(latest.createdAt.getTime() + 90 * 86400000) : null;

  return (
    <>
      <Link href={`/residents/${id}`} className="no-print text-sm font-semibold text-brand-700">← {residentName(r)}</Link>
      <PageHeader
        title="Care plan"
        subtitle={<>{residentName(r)} · Room {r.room} · <strong>{careLevelLabel(r.careLevel)}</strong></>}
        actions={<>{manage && <Link href={`/residents/${id}/assessments/new`} className="btn-primary">New assessment</Link>}<PrintButton /></>}
      />
      {latest ? (
        <p className={`mb-4 rounded-lg p-3 text-sm ${due && due < new Date() ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>
          Last assessment: {ASSESSMENT_TYPES[latest.type]} on {fmtDate(latest.createdAt)} by {latest.user.name}, score {latest.totalScore}.
          {" "}Next review due {fmtDate(due!)}{due! < new Date() && " (overdue)"}.
        </p>
      ) : (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">No assessment yet. Do one to build the care plan.</p>
      )}

      {items.length === 0 ? <Empty>No care plan items.</Empty> : (
        <div className="space-y-3">
          {items.map((it) => (
            <div key={it.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="brand">{domainLabel(it.domain)}</Tag>
                <span className="font-semibold">{it.need}</span>
                <span className="ml-auto text-xs text-slate-500">{FREQ_LABELS[it.frequency]} · {it.shifts.split(",").map((s) => SHIFTS.find((x) => x.key === s)?.label).join(", ")}</span>
              </div>
              <p className="mt-1 text-sm text-slate-700">{it.intervention}</p>
              {manage && (
                <details className="no-print mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-brand-700">Edit</summary>
                  <div className="mt-2 grid gap-4 md:grid-cols-[1fr_auto]">
                    <ActionForm action={saveCarePlanItem} className="space-y-2">
                      <ItemFields residentId={id} it={it} />
                    </ActionForm>
                    <ActionForm action={endCarePlanItem} submitLabel="Remove from plan" danger className="self-end">
                      <input type="hidden" name="id" value={it.id} />
                    </ActionForm>
                  </div>
                </details>
              )}
            </div>
          ))}
        </div>
      )}

      {manage && (
        <details className="no-print card mt-4 p-4">
          <summary className="cursor-pointer font-semibold">Add a custom care plan item</summary>
          <ActionForm action={saveCarePlanItem} submitLabel="Add to plan" className="mt-3 space-y-2">
            <ItemFields residentId={id} />
          </ActionForm>
        </details>
      )}

      <h2 className="mb-2 mt-8 text-lg font-bold">Assessment history</h2>
      {assessments.length === 0 ? <Empty>None yet.</Empty> : (
        <ul className="card divide-y divide-slate-100">
          {assessments.map((a) => (
            <li key={a.id} className="p-3 text-sm">
              <span className="font-semibold">{ASSESSMENT_TYPES[a.type]}</span> · {fmtDateTime(a.createdAt)} · {a.user.name} · score {a.totalScore} · level {a.careLevel}
              {a.notes && <div className="text-slate-600">{a.notes}</div>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ItemFields({ residentId, it }: { residentId: string; it?: { id: string; domain: string; need: string; intervention: string; frequency: string; shifts: string } }) {
  const shifts = new Set((it?.shifts ?? "day").split(","));
  return (
    <>
      <input type="hidden" name="residentId" value={residentId} />
      {it && <input type="hidden" name="id" value={it.id} />}
      <div className="grid gap-2 sm:grid-cols-3">
        <select name="domain" className="input" defaultValue={it?.domain ?? "OTHER"}>
          {DOMAINS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          <option value="OTHER">Other</option>
        </select>
        <input name="need" className="input sm:col-span-2" defaultValue={it?.need} placeholder="Need" required />
      </div>
      <textarea name="intervention" rows={2} className="input" defaultValue={it?.intervention} placeholder="What staff should do" required />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select name="frequency" className="input w-auto" defaultValue={it?.frequency ?? "DAILY"}>
          {Object.entries(FREQ_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {SHIFTS.map((s) => (
          <label key={s.key} className="flex items-center gap-1"><input type="checkbox" name="shifts" value={s.key} defaultChecked={shifts.has(s.key)} /> {s.label}</label>
        ))}
      </div>
    </>
  );
}
