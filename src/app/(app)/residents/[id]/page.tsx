import { canManageOrders } from "@/lib/roles";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { Avatar, PageHeader, StatusBadge, Tag, Empty, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { setResidentStatus } from "../actions";
import { PhotoUpload } from "@/components/photo-upload";
import { VerifyOrderButton } from "@/components/verify-order-button";
import { careLevelLabel } from "@/lib/assessment";
import { addDays, age, fmtDate, fmtDateTime, fmtTime, vitalsSummary } from "@/lib/schedule";

export default async function ResidentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({
    where: { id },
    include: { orders: { orderBy: [{ status: "asc" }, { drugName: "asc" }] } },
  });
  if (!r) notFound();
  const history = await db.administration.findMany({
    where: { residentId: id, recordedAt: { gte: addDays(new Date(), -7) } },
    include: { order: true, user: true, voidedBy: true },
    orderBy: { recordedAt: "desc" },
    take: 60,
  });
  const manage = can(user.role, "manageResidents");
  const orders = canManageOrders(user) && r.status !== "DISCHARGED";
  const active = r.orders.filter((o) => o.status !== "DISCONTINUED");
  const past = r.orders.filter((o) => o.status === "DISCONTINUED");
  const month = new Date().toISOString().slice(0, 7);

  return (
    <>
      <div id="resident-header" className="card mb-6 p-5">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex flex-col items-center gap-1">
            <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={88} />
            {manage && r.status !== "DISCHARGED" && <PhotoUpload residentId={r.id} hasPhoto={!!r.photo} />}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold">{residentName(r)}</h1>
            <div className="text-sm text-slate-600">Room {r.room} · {age(r.dob)} years old · admitted {fmtDate(r.admittedAt)} ({Math.round((new Date().getTime() - r.admittedAt.getTime()) / 86400000)} days)</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <StatusBadge status={r.status} label={r.status === "AWAY" ? `Away: ${r.awayReason}` : r.status === "ACTIVE" ? "In house" : undefined} />
              {r.legalStatus !== "Voluntary" && <Tag tone="slate">{r.legalStatus}</Tag>}
              {r.selfAdminLevel === "INDEPENDENT" && <Tag tone="sky">Self-administers</Tag>}
              {r.careLevel != null && <Tag tone="brand">{careLevelLabel(r.careLevel)}</Tag>}
            </div>
          </div>
          <div className="no-print flex flex-col gap-2">
            {r.status !== "DISCHARGED" && <Link href={`/pass/${r.id}`} className="btn-primary">Pass meds</Link>}
            {manage && <Link href={`/residents/${r.id}/edit`} className="btn-secondary btn-sm">Edit profile</Link>}
          </div>
        </div>
        <div className="no-print mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
          <Link href={`/reports/psych/${r.id}`} className="btn-secondary btn-sm">Psychiatrist report</Link>
          <Link href={`/residents/${r.id}/documents`} className="btn-secondary btn-sm">Documents</Link>
          <Link href={`/forms?resident=${r.id}`} className="btn-secondary btn-sm">Forms</Link>
          <Link href={`/residents/${r.id}/med-list`} className="btn-secondary btn-sm">Med list</Link>
          <Link href={`/reports/mar/${r.id}?month=${month}`} className="btn-secondary btn-sm">MAR</Link>
          <Link href={`/reports/mar/${r.id}?month=${month}&tar=1`} className="btn-secondary btn-sm">TAR</Link>
          <Link href={`/residents/${r.id}/face-sheet`} className="btn-secondary btn-sm">Face sheet</Link>
          <Link href={`/residents/${r.id}/vitals`} className="btn-secondary btn-sm">Vitals</Link>
          <Link href={`/residents/${r.id}/care-plan`} className="btn-secondary btn-sm">Care plan</Link>
          {r.status === "ACTIVE" && <Link href={`/passes/new?r=${r.id}`} className="btn-secondary btn-sm">Start home pass</Link>}
          <Link href={`/incidents/new?resident=${r.id}`} className="btn-secondary btn-sm">Report incident</Link>
          {manage && <a href={`/api/residents/${r.id}/export`} className="btn-text btn-sm" download>Download full record</a>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-4 text-sm lg:col-span-2">
          <dl className="grid grid-cols-[9rem_1fr] gap-y-2">
            <dt className="text-slate-500">Allergies</dt><dd className={r.allergies !== "NKDA" ? "font-bold text-rose-700" : ""}>{r.allergies}</dd>
            <dt className="text-slate-500">Diagnoses</dt><dd>{r.diagnoses || "—"}</dd>
            <dt className="text-slate-500">Legal status</dt><dd>{r.legalStatus}{r.guardian && <> · Guardian: {r.guardian}</>}</dd>
            <dt className="text-slate-500">Psychiatric prescriber</dt><dd>{r.psychiatrist || "—"}</dd>
            <dt className="text-slate-500">Medications</dt><dd>{r.selfAdminLevel === "INDEPENDENT" ? "Self-administers; staff monitor and document" : "Staff assist with self-administration"}</dd>
            <dt className="text-slate-500">Code status</dt><dd className="font-semibold">{r.codeStatus}</dd>
            <dt className="text-slate-500">Date of birth</dt><dd>{r.dob.toLocaleDateString("en-US")}</dd>
            <dt className="text-slate-500">Physician</dt><dd>{r.physician || "—"} {r.physicianPhone}</dd>
            <dt className="text-slate-500">Pharmacy</dt><dd>{r.pharmacy || "—"}</dd>
            <dt className="text-slate-500">Emergency contact</dt><dd>{r.emergencyContact || "—"}</dd>
            <dt className="text-slate-500">Diet notes</dt><dd>{r.dietNotes || "—"}</dd>
          </dl>
        </div>
        {manage && r.status !== "DISCHARGED" && (
          <div className="card space-y-4 p-4">
            <h2 className="text-lg font-semibold">Where they are</h2>
            {r.status === "ACTIVE" ? (
              <ActionForm action={setResidentStatus} submitLabel="Mark away" className="space-y-2">
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="AWAY" />
                <input name="reason" className="input" placeholder="e.g. Hospital, court, AWOL" required />
                <p className="text-xs text-slate-500">Going home for a visit with meds? <Link href={`/passes/new?r=${r.id}`} className="font-bold text-brand-700 underline">Start a home pass</Link> instead.</p>
              </ActionForm>
            ) : (
              <ActionForm action={setResidentStatus} submitLabel="Back in building" className="space-y-2">
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="ACTIVE" />
              </ActionForm>
            )}
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-rose-700">Discharge resident…</summary>
              <ActionForm action={setResidentStatus} submitLabel="Discharge and stop all orders" className="mt-2 space-y-2" danger>
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="DISCHARGED" />
                <input name="reason" className="input" placeholder="Reason / destination" required />
                {active.some((o) => o.type !== "INJECTION" && o.quantityOnHand > 0) && (
                  <div className="space-y-2 rounded-m3-sm bg-slate-100 p-3">
                    <div className="text-sm font-medium">Meds going with them (count together before they leave)</div>
                    {active.filter((o) => o.type !== "INJECTION" && o.quantityOnHand > 0).map((o) => (
                      <label key={o.id} className="flex items-center gap-2 text-sm">
                        <span className="flex-1">{o.drugName} {o.strength} <span className="text-slate-500">({o.quantityOnHand} on hand)</span></span>
                        <input name={`sent_${o.id}`} type="number" min={0} max={o.quantityOnHand} step="0.5" defaultValue={o.quantityOnHand} className="input w-20 py-1.5" aria-label={`Sent: ${o.drugName}`} />
                      </label>
                    ))}
                    <input name="givenTo" className="input" placeholder="Given to (name and relationship, or 'pharmacy')" />
                    <p className="text-xs text-slate-600">Put 0 for anything staying behind to be destroyed or returned.</p>
                  </div>
                )}
              </ActionForm>
            </details>
          </div>
        )}
      </div>

      <section id="meds" className="mt-8">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <h2 className="text-2xl">Medications</h2>
            <p className="text-sm text-slate-600">{active.length} current. Changes show up on the med pass right away, and staff are asked to read them before passing.</p>
          </div>
          {orders && <Link href={`/residents/${r.id}/review`} className="btn-secondary">Review all meds</Link>}
          {orders && <Link href={`/residents/${r.id}/orders/new`} className="btn-primary">Add a med</Link>}
        </div>
        <MedList list={active} residentId={r.id} manage={orders} canCheck={can(user.role, "administer")} userId={user.id} />
        {past.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">Stopped meds ({past.length})</summary>
            <div className="mt-2"><MedList list={past} residentId={r.id} manage={false} canCheck={false} userId={user.id} /></div>
          </details>
        )}
      </section>

      <section className="mt-8">
        <PageHeader title="Last 7 days" />
        {history.length === 0 ? <Empty>No administrations recorded.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">When</th><th className="th">Medication</th><th className="th">Result</th><th className="th">Details</th><th className="th">By</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id} className={h.voidedAt ? "text-slate-400 line-through" : ""}>
                    <td className="td whitespace-nowrap">{fmtDateTime(h.recordedAt)}{h.scheduledFor && <div className="text-xs text-slate-500">for {fmtTime(h.scheduledFor)}</div>}</td>
                    <td className="td">{h.order.drugName} {h.order.strength}{!h.scheduledFor && <> <Tag>PRN</Tag></>}</td>
                    <td className="td"><StatusBadge status={h.status} />{h.late && <> <Tag tone="rose">late</Tag></>}</td>
                    <td className="td text-xs">
                      {[h.reason, vitalsSummary(h.vitals), h.note, h.followUpResult && `follow-up: ${h.followUpResult.toLowerCase().replace("_", " ")}`].filter(Boolean).join(" · ")}
                      {h.voidedAt && <div className="no-underline">Struck out by {h.voidedBy?.initials}: {h.voidReason}</div>}
                    </td>
                    <td className="td"><span className="initials">{h.user.initials}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

type Order = Awaited<ReturnType<typeof db.medOrder.findMany>>[number];

function MedList({ list, residentId, manage, canCheck, userId }: { list: Order[]; residentId: string; manage: boolean; canCheck: boolean; userId: string }) {
  if (list.length === 0) return <Empty>No meds on file. {manage ? "Tap Add a med to enter their first one." : ""}</Empty>;
  return (
    <ul className="card divide-y divide-slate-200/70 p-0">
      {list.map((o) => {
        const low = o.status === "ACTIVE" && o.type !== "INJECTION" && o.quantityOnHand <= o.refillThreshold;
        const unchecked = !o.verifiedAt && o.status !== "DISCONTINUED";
        return (
          <li key={o.id} className="flex flex-wrap items-start gap-4 px-4 py-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link href={`/residents/${residentId}/orders/${o.id}`} className="text-base font-medium text-slate-900 hover:underline">{o.drugName} {o.strength}</Link>
                {o.psychotropic && <Tag tone="violet">Psych</Tag>}
                {o.controlled && <Tag tone="slate">C-{o.schedule}</Tag>}
                {o.highAlert && <Tag tone="amber">High alert</Tag>}
                {o.category === "TREATMENT" && <Tag tone="brand">Treatment</Tag>}
                {o.status !== "ACTIVE" && <StatusBadge status={o.status} />}
                {unchecked && <Tag tone="clay">Needs second check</Tag>}
              </div>
              <div className="text-sm text-slate-700">
                {o.doseText} · {o.route} · {o.type === "INJECTION" ? `every ${o.injectionDays} days` : o.type === "PRN" ? `as needed (${o.frequencyText.toLowerCase()})` : `${o.frequencyText.toLowerCase()} at ${o.times.split(",").map(clock).join(", ")}`}
              </div>
              <div className="text-xs text-slate-600">
                For {o.indication.charAt(0).toLowerCase() + o.indication.slice(1)} · {o.prescriber}
                {o.type !== "INJECTION" && o.status !== "DISCONTINUED" && <> · <span className={low ? "font-medium text-rose-700" : ""}>{o.quantityOnHand} on hand{low ? ", refill soon" : ""}</span></>}
                {o.statusReason && <> · {o.statusReason}</>}
              </div>
              {unchecked && canCheck && o.createdById !== userId && <div className="mt-2"><VerifyOrderButton orderId={o.id} compact /></div>}
            </div>
            {manage && (
              <div className="flex flex-wrap gap-1">
                <Link href={`/residents/${residentId}/orders/${o.id}?change=1`} className="btn-text btn-sm">Change dose or time</Link>
                <Link href={`/residents/${residentId}/orders/${o.id}#hold`} className="btn-text btn-sm">{o.status === "ON_HOLD" ? "Resume" : "Hold"}</Link>
                <Link href={`/residents/${residentId}/orders/${o.id}#stop`} className="btn-text btn-sm text-rose-700">Stop</Link>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "08:00" -> "8:00 AM" (a time of day, not a moment, so no time zone conversion). */
function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
