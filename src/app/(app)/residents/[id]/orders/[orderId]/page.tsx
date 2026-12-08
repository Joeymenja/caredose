import { notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, StatusBadge, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { OrderFields } from "@/components/order-fields";
import { saveOrder, setOrderStatus } from "../../../actions";
import { fmtDate, fmtDateTime } from "@/lib/schedule";

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string; orderId: string }>; searchParams: Promise<{ change?: string }> }) {
  const user = await requireUser();
  const { orderId, id } = await params;
  await requireResidentAccess(user, id);
  const { change } = await searchParams;
  const o = await db.medOrder.findUnique({ where: { id: orderId }, include: { resident: true, createdBy: true } });
  if (!o) notFound();
  const manage = can(user.role, "manageOrders") && o.status !== "DISCONTINUED";

  if (change && manage) {
    return (
      <>
        <PageHeader title={`Change order: ${o.drugName}`} subtitle="Saving discontinues the current order and starts a new one today. Both stay on the MAR." />
        <div className="card p-6">
          <ActionForm action={saveOrder} submitLabel="Save changed order">
            <OrderFields residentId={o.residentId} o={o} replace />
          </ActionForm>
        </div>
      </>
    );
  }

  return (
    <>
      <Link href={`/residents/${o.residentId}`} className="text-sm font-semibold text-brand-700">← {residentName(o.resident)}</Link>
      <PageHeader
        title={`${o.drugName} ${o.strength}`}
        subtitle={<>{o.doseText} · {o.route} · {o.frequencyText} <StatusBadge status={o.status} /></>}
        actions={manage && <Link href="?change=1" className="btn-secondary">Change order</Link>}
      />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-4 text-sm">
          <dl className="grid grid-cols-[10rem_1fr] gap-y-2">
            <dt className="text-slate-500">Indication</dt><dd>{o.indication}</dd>
            <dt className="text-slate-500">Type</dt><dd>{o.type === "PRN" ? "As needed (PRN)" : `Scheduled at ${o.times}`}</dd>
            {o.type === "PRN" && <><dt className="text-slate-500">PRN limits</dt><dd>{o.prnMinHours ? `every ${o.prnMinHours}h min` : "no interval"}{o.prnMaxPerDay ? `, max ${o.prnMaxPerDay}/24h` : ""}; follow-up after {o.prnFollowUpMins} min</dd></>}
            <dt className="text-slate-500">Instructions</dt><dd>{o.instructions || "—"}</dd>
            <dt className="text-slate-500">Required checks</dt><dd>{o.requiredVitals || "—"}</dd>
            <dt className="text-slate-500">Hold parameters</dt><dd>{[o.holdPulseBelow && `pulse < ${o.holdPulseBelow}`, o.holdSbpBelow && `SBP < ${o.holdSbpBelow}`, o.holdBgBelow && `BG < ${o.holdBgBelow}`].filter(Boolean).join(", ") || "—"}</dd>
            <dt className="text-slate-500">Controlled</dt><dd>{o.controlled ? <Tag tone="violet">C-{o.schedule}</Tag> : "No"}</dd>
            <dt className="text-slate-500">Prescriber</dt><dd>{o.prescriber}</dd>
            <dt className="text-slate-500">Dates</dt><dd>{fmtDate(o.startDate)} → {o.endDate ? fmtDate(o.endDate) : "ongoing"}</dd>
            <dt className="text-slate-500">On hand</dt><dd>{o.quantityOnHand} (refill alert at {o.refillThreshold})</dd>
            <dt className="text-slate-500">Entered</dt><dd>{fmtDateTime(o.createdAt)} by {o.createdBy?.name ?? "—"}</dd>
            {o.statusReason && <><dt className="text-slate-500">Status reason</dt><dd>{o.statusReason}</dd></>}
          </dl>
        </div>
        {manage && (
          <div className="space-y-4">
            {o.status === "ACTIVE" ? (
              <div className="card p-4">
                <h3 className="mb-2 font-bold">Hold order</h3>
                <ActionForm action={setOrderStatus} submitLabel="Put on hold">
                  <input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="ON_HOLD" />
                  <input name="reason" className="input" placeholder="Reason, e.g. per Dr. Ramos, hold 3 days" required />
                </ActionForm>
              </div>
            ) : (
              <div className="card p-4">
                <h3 className="mb-2 font-bold">Resume order</h3>
                <ActionForm action={setOrderStatus} submitLabel="Resume">
                  <input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="ACTIVE" />
                </ActionForm>
              </div>
            )}
            <div className="card p-4">
              <h3 className="mb-2 font-bold">Discontinue order</h3>
              <ActionForm action={setOrderStatus} submitLabel="Discontinue" danger>
                <input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="DISCONTINUED" />
                <input name="reason" className="input" placeholder="Reason / who ordered it" required />
              </ActionForm>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
