import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, StatusBadge, Tag, Empty, residentName, Stat } from "@/components/ui";
import { getActiveHome } from "@/lib/homes";
import { addDays, fmtDateTime, fmtTime, PASS_WINDOW_MIN, slotsForDay, startOfDay } from "@/lib/schedule";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const sp = await searchParams;
  const now = new Date();
  const from = sp.from ? new Date(sp.from + "T00:00:00") : addDays(startOfDay(now), -6);
  const to = sp.to ? new Date(sp.to + "T00:00:00") : startOfDay(now);
  const end = addDays(to, 1);

  const admins = await db.administration.findMany({
    where: { voidedAt: null, recordedAt: { gte: from, lt: end }, resident: { homeId } },
    include: { order: true, resident: true, user: true },
    orderBy: { recordedAt: "desc" },
  });
  const exceptions = admins.filter((a) => a.status !== "GIVEN" || a.late);
  const prn = admins.filter((a) => a.scheduledFor === null && a.status === "GIVEN");

  // Missed = scheduled doses whose window has closed with nothing documented.
  const orders = await db.medOrder.findMany({
    where: { type: "SCHEDULED", startDate: { lt: end }, OR: [{ endDate: null }, { endDate: { gte: from } }], resident: { status: { not: "DISCHARGED" }, homeId } },
    include: { resident: true },
  });
  const documented = await db.administration.findMany({
    where: { voidedAt: null, scheduledFor: { gte: from, lt: end }, resident: { homeId } },
    select: { orderId: true, scheduledFor: true },
  });
  const docSet = new Set(documented.map((d) => `${d.orderId}|${d.scheduledFor!.getTime()}`));
  const cutoff = new Date(now.getTime() - PASS_WINDOW_MIN * 60000);
  const missed: { order: (typeof orders)[number]; time: Date }[] = [];
  for (let day = new Date(from); day < end; day = addDays(day, 1)) {
    for (const o of orders) {
      for (const t of slotsForDay(o, day)) {
        if (t > cutoff) continue;
        if (o.endDate && t > o.endDate) continue;
        if (o.status === "ON_HOLD") continue;
        if (!docSet.has(`${o.id}|${t.getTime()}`)) missed.push({ order: o, time: t });
      }
    }
  }
  missed.sort((a, b) => b.time.getTime() - a.time.getTime());

  const residents = await db.resident.findMany({ where: { status: { not: "DISCHARGED" }, homeId }, orderBy: { lastName: "asc" } });
  const month = ymd(now).slice(0, 7);
  const prnEff = { EFFECTIVE: 0, PARTIAL: 0, NOT_EFFECTIVE: 0, pending: 0 };
  prn.forEach((p) => (p.followUpResult ? prnEff[p.followUpResult as keyof typeof prnEff]++ : prnEff.pending++));

  return (
    <>
      <PageHeader eyebrow={home?.name} title="Reports" subtitle={`${from.toLocaleDateString("en-US")} to ${to.toLocaleDateString("en-US")}. Everything a manager, nurse or surveyor asks for, ready to print.`} />
      <form className="no-print mb-6 flex flex-wrap items-end gap-3">
        <div><label className="label">From</label><input type="date" name="from" defaultValue={ymd(from)} className="input" /></div>
        <div><label className="label">To</label><input type="date" name="to" defaultValue={ymd(to)} className="input" /></div>
        <button className="btn-primary">Run</button>
      </form>

      <section className="card mb-6 p-5">
        <h2 className="mb-1 text-lg font-semibold">Per-resident printouts</h2>
        <p className="mb-3 text-sm text-slate-600">Monthly MAR, and a one-page summary to take to psychiatry appointments (adherence, refusals, PRN use and whether it helped).</p>
        <div className="divide-y divide-slate-100">
          {residents.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="mr-auto font-bold">{residentName(r)}</span>
              <Link href={`/reports/psych/${r.id}`} className="btn-secondary btn-sm">Psychiatrist report</Link>
              <Link href={`/reports/mar/${r.id}?month=${month}`} className="btn-secondary btn-sm">MAR</Link>
              <Link href={`/residents/${r.id}/med-list`} className="btn-secondary btn-sm">Med list</Link>
            </div>
          ))}
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Doses documented" value={admins.length} />
        <Stat label="Missed (blank)" value={missed.length} tone={missed.length ? "rose" : "slate"} />
        <Stat label="Refused / held / other" value={exceptions.filter((e) => e.status !== "GIVEN").length} tone="amber" />
        <Stat label="Signed late" value={exceptions.filter((e) => e.late && e.status === "GIVEN").length} tone="amber" />
      </div>

      <Section title={`Missed doses (${missed.length})`}>
        {missed.length === 0 ? <Empty>No missed doses in this range.</Empty> : (
          <Table head={["Scheduled", "Resident", "Medication"]}>
            {missed.slice(0, 200).map((m) => (
              <tr key={`${m.order.id}${m.time.getTime()}`}>
                <td className="td whitespace-nowrap">{fmtDateTime(m.time)}</td>
                <td className="td">{residentName(m.order.resident)}</td>
                <td className="td">{m.order.drugName} {m.order.strength}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      <Section title={`Refusals, holds and late doses (${exceptions.length})`}>
        {exceptions.length === 0 ? <Empty>None.</Empty> : (
          <Table head={["When", "Resident", "Medication", "Result", "Reason / note", "By"]}>
            {exceptions.map((a) => (
              <tr key={a.id}>
                <td className="td whitespace-nowrap">{fmtDateTime(a.recordedAt)}{a.scheduledFor && <div className="text-xs text-slate-500">due {fmtTime(a.scheduledFor)}</div>}</td>
                <td className="td">{residentName(a.resident)}</td>
                <td className="td">{a.order.drugName} {a.order.strength}</td>
                <td className="td"><StatusBadge status={a.status} />{a.late && <> <Tag tone="rose">late</Tag></>}</td>
                <td className="td text-xs">{[a.reason, a.note].filter(Boolean).join(" · ")}</td>
                <td className="td"><span className="initials">{a.user.initials}</span></td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      <Section title={`PRN use (${prn.length})`}>
        <p className="mb-2 text-sm text-slate-600">
          Effective {prnEff.EFFECTIVE} · partly {prnEff.PARTIAL} · not effective {prnEff.NOT_EFFECTIVE} · follow-up pending {prnEff.pending}
        </p>
        {prn.length === 0 ? <Empty>No PRN doses.</Empty> : (
          <Table head={["When", "Resident", "Medication", "Reason", "Follow-up", "By"]}>
            {prn.map((a) => (
              <tr key={a.id}>
                <td className="td whitespace-nowrap">{fmtDateTime(a.recordedAt)}</td>
                <td className="td">{residentName(a.resident)}</td>
                <td className="td">{a.order.drugName} {a.order.strength}{a.order.controlled && <> <Tag tone="violet">C-{a.order.schedule}</Tag></>}</td>
                <td className="td text-xs">{a.reason}</td>
                <td className="td text-xs">{a.prnBefore != null && <Tag>{a.prnBefore}{a.prnAfter != null ? ` → ${a.prnAfter}` : ""}/10</Tag>} {a.followUpResult ? `${a.followUpResult.toLowerCase().replace("_", " ")}${a.followUpNote ? `: ${a.followUpNote}` : ""}` : <Tag tone="amber">pending</Tag>}</td>
                <td className="td"><span className="initials">{a.user.initials}</span></td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mb-8"><h2 className="mb-3 text-xl font-semibold">{title}</h2>{children}</section>;
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full">
        <thead className="border-b border-slate-200 bg-slate-50"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}
