import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { Avatar, PageHeader, StatusBadge, Tag, Empty, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { setResidentStatus } from "../actions";
import { PhotoUpload } from "@/components/photo-upload";
import { careLevelLabel } from "@/lib/assessment";
import { addDays, age, fmtDate, fmtDateTime, fmtTime, vitalsSummary } from "@/lib/schedule";

export default async function ResidentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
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
  const orders = can(user.role, "manageOrders") && r.status !== "DISCHARGED";
  const active = r.orders.filter((o) => o.status !== "DISCONTINUED");
  const past = r.orders.filter((o) => o.status === "DISCONTINUED");
  const month = new Date().toISOString().slice(0, 7);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <div className="flex flex-col items-center gap-1">
          <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={80} />
          {manage && r.status !== "DISCHARGED" && <PhotoUpload residentId={r.id} hasPhoto={!!r.photo} />}
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{residentName(r)}</h1>
          <div className="text-sm text-slate-600">Room {r.room} · {r.wing} · {age(r.dob)} yrs · admitted {fmtDate(r.admittedAt)}</div>
          <div className="mt-1 flex gap-2"><StatusBadge status={r.status} label={r.status === "AWAY" ? `Away: ${r.awayReason}` : undefined} /><Tag tone="brand">{careLevelLabel(r.careLevel)}</Tag></div>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {r.status !== "DISCHARGED" && <Link href={`/pass/${r.id}`} className="btn-primary">Pass meds</Link>}
          <Link href={`/residents/${r.id}/med-list`} className="btn-secondary">Print med list</Link>
          <Link href={`/residents/${r.id}/face-sheet`} className="btn-secondary">Face sheet</Link>
          <Link href={`/reports/mar/${r.id}?month=${month}`} className="btn-secondary">Monthly MAR</Link>
          <Link href={`/reports/mar/${r.id}?month=${month}&tar=1`} className="btn-secondary">TAR</Link>
          <Link href={`/residents/${r.id}/vitals`} className="btn-secondary">Vitals</Link>
          <Link href={`/residents/${r.id}/care-plan`} className="btn-secondary">Care plan</Link>
          <Link href={`/incidents/new?resident=${r.id}`} className="btn-secondary">Report incident</Link>
          {manage && <Link href={`/residents/${r.id}/edit`} className="btn-secondary">Edit</Link>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-4 text-sm lg:col-span-2">
          <dl className="grid grid-cols-[9rem_1fr] gap-y-2">
            <dt className="text-slate-500">Allergies</dt><dd className={r.allergies !== "NKDA" ? "font-bold text-rose-700" : ""}>{r.allergies}</dd>
            <dt className="text-slate-500">Code status</dt><dd className="font-semibold">{r.codeStatus}</dd>
            <dt className="text-slate-500">Diagnoses</dt><dd>{r.diagnoses || "—"}</dd>
            <dt className="text-slate-500">Date of birth</dt><dd>{r.dob.toLocaleDateString("en-US")}</dd>
            <dt className="text-slate-500">Physician</dt><dd>{r.physician || "—"} {r.physicianPhone}</dd>
            <dt className="text-slate-500">Pharmacy</dt><dd>{r.pharmacy || "—"}</dd>
            <dt className="text-slate-500">Emergency / POA</dt><dd>{r.emergencyContact || "—"}</dd>
            <dt className="text-slate-500">Diet notes</dt><dd>{r.dietNotes || "—"}</dd>
          </dl>
        </div>
        {manage && r.status !== "DISCHARGED" && (
          <div className="card space-y-4 p-4">
            <h2 className="font-bold">Resident status</h2>
            {r.status === "ACTIVE" ? (
              <ActionForm action={setResidentStatus} submitLabel="Mark away" className="space-y-2">
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="AWAY" />
                <input name="reason" className="input" placeholder="e.g. Hospital, family visit" required />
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
              </ActionForm>
            </details>
          </div>
        )}
      </div>

      <section className="mt-8">
        <PageHeader title="Medication orders" actions={orders && <Link href={`/residents/${r.id}/orders/new`} className="btn-primary">New order</Link>} />
        <OrderTable list={active} residentId={r.id} />
        {past.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-600">Discontinued orders ({past.length})</summary>
            <div className="mt-2"><OrderTable list={past} residentId={r.id} /></div>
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
                    <td className="td">{h.user.initials}</td>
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

function OrderTable({ list, residentId }: { list: Awaited<ReturnType<typeof db.medOrder.findMany>>; residentId: string }) {
  if (list.length === 0) return <Empty>No orders.</Empty>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Medication</th><th className="th">Dose / route</th><th className="th">When</th><th className="th">For</th><th className="th">On hand</th><th className="th">Status</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {list.map((o) => (
            <tr key={o.id} className="hover:bg-slate-50">
              <td className="td">
                <Link href={`/residents/${residentId}/orders/${o.id}`} className="font-semibold text-brand-900 hover:underline">{o.drugName} {o.strength}</Link>
                {o.controlled && <> <Tag tone="violet">C-{o.schedule}</Tag></>}
                {o.category === "TREATMENT" && <> <Tag tone="brand">TAR</Tag></>}
              </td>
              <td className="td">{o.doseText} · {o.route}</td>
              <td className="td">{o.type === "PRN" ? <Tag>PRN</Tag> : o.times.split(",").map((t) => <span key={t} className="mr-1 inline-block rounded bg-slate-100 px-1.5 text-xs">{t}</span>)}<div className="text-xs text-slate-500">{o.frequencyText}</div></td>
              <td className="td">{o.indication}</td>
              <td className={`td ${o.status === "ACTIVE" && o.quantityOnHand <= o.refillThreshold ? "font-bold text-rose-700" : ""}`}>{o.quantityOnHand}</td>
              <td className="td"><StatusBadge status={o.status} />{o.statusReason && <div className="text-xs text-slate-500">{o.statusReason}</div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
