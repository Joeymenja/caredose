import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { injectionsDue } from "@/lib/queries";
import { getActiveHome } from "@/lib/homes";
import { PageHeader, Avatar, Tag, Empty, residentName, StatusBadge } from "@/components/ui";
import { InjectionForm } from "@/components/injection-form";
import { fmtDate } from "@/lib/schedule";

export default async function Injections() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const list = await injectionsDue(home?.id ?? "__none__");
  const history = await db.administration.findMany({
    where: { order: { type: "INJECTION" }, resident: { homeId: home?.id ?? "__none__" }, voidedAt: null },
    include: { order: true, resident: true, user: true },
    orderBy: { recordedAt: "desc" },
    take: 30,
  });
  const canRecord = can(user.role, "administer");

  return (
    <>
      <PageHeader
        eyebrow="Med pass"
        title="Long-acting injections"
        subtitle="Monthly and every-few-weeks shots given at the clinic or by the nurse. Missing one can mean a relapse, so CareDose counts down and flags them early."
      />
      {list.length === 0 ? <Empty icon="💉">No long-acting injections in this home.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((i) => {
            const pct = Math.max(0, Math.min(1, 1 - i.daysLeft / i.interval));
            const tone = i.daysLeft < 0 ? "rose" : i.daysLeft <= 3 ? "clay" : "brand";
            const last = history.find((h) => h.orderId === i.order.id && h.status === "GIVEN");
            return (
              <div key={i.order.id} className="card p-5">
                <div className="flex items-start gap-3">
                  <Avatar first={i.resident.firstName} last={i.resident.lastName} color={i.resident.avatarColor} photo={i.resident.photo} size={46} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/residents/${i.resident.id}`} className="font-extrabold hover:underline">{residentName(i.resident)}</Link>
                    <div className="text-sm text-slate-700">{i.order.drugName} · {i.order.strength}</div>
                    <div className="text-xs text-slate-500">Every {i.interval} days · {i.order.prescriber}</div>
                  </div>
                  <div className="text-right">
                    <div className={`text-3xl font-semibold leading-none ${tone === "rose" ? "text-rose-600" : tone === "clay" ? "text-clay-600" : "text-brand-700"}`} style={{ fontFamily: "var(--font-display)" }}>
                      {i.daysLeft < 0 ? `${-i.daysLeft}d` : i.daysLeft === 0 ? "Today" : `${i.daysLeft}d`}
                    </div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">{i.daysLeft < 0 ? "overdue" : i.daysLeft === 0 ? "due" : "until due"}</div>
                  </div>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${tone === "rose" ? "bg-rose-500" : tone === "clay" ? "bg-clay-500" : "bg-brand-500"}`} style={{ width: `${pct * 100}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-500">
                  <span>Last: {i.last ? `${fmtDate(i.last)}${last?.injectionSite ? ` · ${last.injectionSite}` : ""}` : "none recorded"}</span>
                  <span className="font-bold text-slate-700">Due {fmtDate(i.due)}</span>
                </div>
                {i.order.instructions && <p className="mt-2 text-xs text-slate-600">{i.order.instructions}</p>}
                {canRecord && <div className="mt-3"><InjectionForm orderId={i.order.id} lastSite={last?.injectionSite} defaultPlace={last?.givenAt ?? ""} /></div>}
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <section className="card mt-8 overflow-x-auto p-5">
          <h2 className="mb-3 text-lg font-semibold">Injection history</h2>
          <table className="w-full">
            <thead><tr className="border-b border-slate-200"><th className="th">Date</th><th className="th">Resident</th><th className="th">Medication</th><th className="th">Result</th><th className="th">Site / place</th><th className="th">Recorded by</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="td whitespace-nowrap">{fmtDate(h.recordedAt)}</td>
                  <td className="td">{h.resident.firstName} {h.resident.lastName}</td>
                  <td className="td">{h.order.drugName.split(" (")[0]} {h.order.strength}</td>
                  <td className="td"><StatusBadge status={h.status} /></td>
                  <td className="td text-slate-600">{[h.injectionSite, h.givenAt].filter(Boolean).join(" · ") || h.note}</td>
                  <td className="td"><span className="initials">{h.user.initials}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="mt-4 text-xs text-slate-500">{list.filter((i) => i.daysLeft < 0).length ? <Tag tone="rose">Overdue injections should be reported to the prescriber today.</Tag> : null}</p>
    </>
  );
}
