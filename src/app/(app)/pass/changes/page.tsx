import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingAcks } from "@/lib/queries";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, Avatar, StatusBadge, Empty, residentName, Section } from "@/components/ui";
import { AckButton } from "@/components/record-dose";
import { addDays, fmtDateTime } from "@/lib/schedule";

export default async function MedChanges() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const pending = await pendingAcks(user.id, home?.id);
  const recent = await db.medOrder.findMany({
    where: { changedAt: { gte: addDays(new Date(), -14) }, resident: { homeId: home?.id ?? "__none__" } },
    include: { resident: true, acks: { include: { user: true }, orderBy: { ackAt: "asc" } } },
    orderBy: { changedAt: "desc" },
  });
  const staff = await db.user.findMany({ where: { active: true, role: { in: ["BHT", "MEDTECH", "NURSE", "BHP"] }, homes: { some: { homeId: home?.id ?? "" } } }, orderBy: { name: "asc" } });

  const byResident = new Map<string, typeof pending>();
  for (const p of pending) byResident.set(p.residentId, [...(byResident.get(p.residentId) ?? []), p]);

  return (
    <>
      <PageHeader
        eyebrow="Med pass"
        title="Medication changes"
        subtitle="New, changed, held and stopped orders from the last 14 days. Each person confirms they've read a change before signing for that med, so nobody gives yesterday's dose."
        actions={pending.length > 1 ? <AckButton orderIds={pending.map((p) => p.id)} label={`I've read all ${pending.length}`} className="btn-primary" /> : undefined}
      />
      {pending.length === 0 ? (
        <Empty icon="✅">You&apos;re up to date on every change.</Empty>
      ) : (
        <div className="space-y-4">
          {[...byResident.values()].map((list) => {
            const r = list[0].resident;
            return (
              <div key={r.id} className="card p-5">
                <div className="mb-3 flex items-center gap-3">
                  <Avatar first={r.firstName} last={r.lastName} color={r.avatarColor} photo={r.photo} size={40} />
                  <Link href={`/pass/${r.id}`} className="text-lg font-extrabold hover:underline">{residentName(r)}</Link>
                </div>
                <ul className="space-y-2">
                  {list.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-clay-200 bg-clay-50/60 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold">{o.drugName} {o.strength} {o.status !== "ACTIVE" && <StatusBadge status={o.status} />}</div>
                        <div className="text-sm text-slate-700">{o.changeSummary}</div>
                        <div className="text-xs text-slate-500">{fmtDateTime(o.changedAt)}{o.createdBy && <> · entered by {o.createdBy.name}</>}</div>
                      </div>
                      <AckButton orderIds={[o.id]} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <Section title="Who has seen each change" className="mt-8">
        {recent.length === 0 ? <Empty>No changes in the last 14 days.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="border-b border-slate-200"><th className="th">Change</th><th className="th">Read by</th><th className="th">Still to read</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {recent.map((o) => {
                  const seen = o.acks.filter((a) => a.ackAt >= o.changedAt);
                  const seenIds = new Set(seen.map((a) => a.userId));
                  const missing = staff.filter((s) => !seenIds.has(s.id));
                  return (
                    <tr key={o.id}>
                      <td className="td"><b>{o.resident.firstName} {o.resident.lastName[0]}.</b> · {o.drugName.split(" (")[0]} {o.strength}<div className="text-xs text-slate-500">{o.changeSummary}</div></td>
                      <td className="td">{seen.length ? [...new Map(seen.map((a) => [a.userId, a])).values()].map((a) => <span key={a.id} className="initials mr-2 text-lg" title={`${a.user.name}, ${fmtDateTime(a.ackAt)}`}>{a.user.initials}</span>) : <span className="text-slate-400">Nobody yet</span>}</td>
                      <td className="td text-xs text-slate-600">{missing.length ? missing.map((m) => m.name.split(",")[0]).join(", ") : <span className="font-bold text-brand-700">Everyone</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
