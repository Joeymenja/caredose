import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { INCIDENT_TYPES } from "@/lib/incidents";
import { fmtDateTime } from "@/lib/schedule";
import { updateIncident } from "../actions";

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const i = await db.incident.findUnique({ where: { id: (await params).id }, include: { resident: true, user: true, closedBy: true } });
  if (!i) notFound();
  const open = i.status === "OPEN";
  return (
    <>
      <Link href="/incidents" className="no-print text-sm font-semibold text-brand-700">← Incidents</Link>
      <PageHeader
        title={`${INCIDENT_TYPES[i.type]}: ${residentName(i.resident)}`}
        subtitle={<>{fmtDateTime(i.occurredAt)} · {i.location} · reported by {i.user.name} {open ? <Tag tone="amber">Open</Tag> : <Tag>Closed</Tag>}</>}
        actions={<PrintButton />}
      />
      <div className="card space-y-4 p-6 text-sm">
        <Field label="What happened">{i.description}</Field>
        <Field label="Injuries">{i.injury}</Field>
        <Field label="Actions taken">{i.actionsTaken}</Field>
        <div className="grid gap-2 sm:grid-cols-3">
          <Field label="Witnessed">{i.witnessed ? "Yes" : "No"}</Field>
          <Field label="Physician notified">{i.physicianNotified ? fmtDateTime(i.physicianNotified) : <span className="font-semibold text-rose-600">Not yet</span>}</Field>
          <Field label="Family / POA notified">{i.familyNotified ? fmtDateTime(i.familyNotified) : <span className="font-semibold text-amber-600">Not yet</span>}</Field>
        </div>
        <Field label="Follow-up">{i.followUp || "—"}</Field>
        {!open && <Field label="Closed">{fmtDateTime(i.closedAt!)} by {i.closedBy?.name}</Field>}
      </div>
      {open && can(user.role, "notes") && (
        <div className="no-print card mt-6 p-4">
          <h2 className="mb-2 font-bold">Add follow-up</h2>
          <ActionForm action={updateIncident} className="space-y-3">
            <input type="hidden" name="id" value={i.id} />
            <textarea name="followUp" rows={2} className="input" placeholder="e.g. Neuro checks normal x 72h. Floor mat added to care plan." />
            <div className="flex flex-wrap gap-4 text-sm">
              {!i.physicianNotified && <label className="flex items-center gap-2"><input type="checkbox" name="physicianNotified" /> Physician notified now</label>}
              {!i.familyNotified && <label className="flex items-center gap-2"><input type="checkbox" name="familyNotified" /> Family notified now</label>}
              {can(user.role, "manageOrders") && <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="close" /> Close this report</label>}
            </div>
          </ActionForm>
        </div>
      )}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><div className="label">{label}</div><div className="whitespace-pre-wrap">{children}</div></div>;
}
