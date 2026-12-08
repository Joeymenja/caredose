import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { getShiftCharting, isRequired } from "@/lib/charting";
import { Avatar, Tag, Empty, residentName } from "@/components/ui";
import { AdlChart } from "@/components/adl-chart";
import { DOMAINS, FREQ_LABELS, ADL_STATUS, ASSIST_LEVELS } from "@/lib/assessment";
import { fmtTime } from "@/lib/schedule";

export default async function ChartResident({ params }: { params: Promise<{ residentId: string }> }) {
  const user = await requireUser();
  const { residentId } = await params;
  await requireResidentAccess(user, residentId);
  const r = await db.resident.findUnique({ where: { id: residentId } });
  if (!r) notFound();
  const { label, items } = await getShiftCharting(residentId);
  const canChart = can(user.role, "administer");
  return (
    <>
      <Link href="/charting" className="text-sm font-semibold text-brand-700">← All residents</Link>
      <div className="mb-6 mt-3 flex items-center gap-4">
        <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={64} />
        <div>
          <h1 className="text-2xl font-bold">{residentName(r)}</h1>
          <div className="text-sm text-slate-600">Room {r.room} · charting for {label.toLowerCase()}</div>
        </div>
        <Link href={`/residents/${r.id}/care-plan`} className="btn-secondary ml-auto">Full care plan</Link>
      </div>
      {items.length === 0 ? <Empty>Nothing on the care plan for this part of the day.</Empty> : (
        <div className="space-y-3">
          {items.map((it) => {
            const last = it.entries[0];
            const repeatable = !isRequired(it.frequency);
            return (
              <div key={it.id} data-item={it.domain} className={`card p-4 ${!last && isRequired(it.frequency) ? "border-amber-300" : ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone="brand">{DOMAINS.find((d) => d.key === it.domain)?.label ?? it.domain}</Tag>
                  <span className="font-semibold">{it.need}</span>
                  <span className="ml-auto text-xs text-slate-500">{FREQ_LABELS[it.frequency]}</span>
                </div>
                <p className="mt-1 text-sm text-slate-700">{it.intervention}</p>
                {last && (
                  <p className="mt-2 text-sm text-slate-600">
                    <span className={last.status === "DONE" ? "font-semibold text-emerald-700" : "font-semibold text-orange-700"}>✓ {ADL_STATUS[last.status]}</span>
                    {last.assist && <> · {ASSIST_LEVELS[last.assist]}</>} · {last.user.initials} at {fmtTime(last.createdAt)}
                    {last.note && <> · “{last.note}”</>}
                  </p>
                )}
                {canChart && (!last || repeatable) && <AdlChart itemId={it.id} />}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
