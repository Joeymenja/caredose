import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { WitnessFields } from "@/components/witness-fields";
import { submitShiftCount } from "../../inventory/actions";
import { getActiveHome } from "@/lib/homes";

export default async function ShiftCountPage() {
  const user = await requireUser("inventory");
  const home = await getActiveHome(user);
  const orders = await db.medOrder.findMany({
    where: { controlled: true, status: { not: "DISCONTINUED" }, resident: { homeId: home?.id ?? "__none__", status: { not: "DISCHARGED" } } },
    include: { resident: true },
    orderBy: [{ resident: { room: "asc" } }, { drugName: "asc" }],
  });
  return (
    <>
      <PageHeader eyebrow={home?.name} title="Controlled med count" subtitle={`Counting: ${user.name}. Count each card or bottle together with the person taking the keys, then both sign.`} />
      <div className="card p-6">
        <ActionForm action={submitShiftCount} submitLabel="Sign and save count">
          <p className="text-sm text-slate-600">Enter what you physically count. The expected balance is hidden so the count is blind.</p>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="flex-1 text-sm">
                  <div className="font-semibold">{o.drugName} {o.strength}</div>
                  <div className="text-slate-500">{residentName(o.resident)} · Room {o.resident.room}</div>
                </div>
                <input name={`count_${o.id}`} type="number" min={0} step="0.5" inputMode="decimal" className="input w-28" required aria-label={`Count for ${o.drugName}`} />
              </div>
            ))}
          </div>
          <div>
            <label className="label">Note (required if anything doesn&apos;t match)</label>
            <textarea name="note" className="input" rows={2} />
          </div>
          <WitnessFields title="Person taking the keys" />
        </ActionForm>
      </div>
    </>
  );
}
