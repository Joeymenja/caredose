import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, StatusBadge, Tag, Empty, residentName } from "@/components/ui";
import { addDays, fmtDateTime, fmtTime, PASS_WINDOW_MIN, slotsForDay, startOfDay } from "@/lib/schedule";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const now = new Date();
  const from = sp.from ? new Date(sp.from + "T00:00:00") : addDays(startOfDay(now), -6);
  const to = sp.to ? new Date(sp.to + "T00:00:00") : startOfDay(now);
  const end = addDays(to, 1);

  const admins = await db.administration.findMany({
    where: { voidedAt: null, recordedAt: { gte: from, lt: end } },
    include: { order: true, resident: true, user: true },
    orderBy: { recordedAt: "desc" },
  });
  const exceptions = admins.filter((a) => a.status !== "GIVEN" || a.late);
  const prn = admins.filter((a) => a.scheduledFor === null && a.status === "GIVEN");

  // Missed = scheduled doses whose window has closed with nothing documented.
  const orders = await db.medOrder.findMany({
    where: { type: "SCHEDULED", startDate: { lt: end }, OR: [{ endDate: null }, { endDate: { gte: from } }], resident: { status: { not: "DISCHARGED" } } },
    include: { resident: true },
  });
  const documented = await db.administration.findMany({
    where: { voidedAt: null, scheduledFor: { gte: from, lt: end } },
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

  const residents = await db.resident.findMany({ where: { status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } });
  const month = ymd(now).slice(0, 7);
  const prnEff = { EFFECTIVE: 0, PARTIAL: 0, NOT_EFFECTIVE: 0, pending: 0 };
  prn.forEach((p) => (p.followUpResult ? prnEff[p.followUpResult as keyof typeof prnEff]++ : prnEff.pending++));

  return (
    <>
      <PageHeader title="Reports" subtitle={`${from.toLocaleDateString("en-US")} to ${to.toLocaleDateString("en-US")}`} />
      <form className="no-print mb-6 flex flex-wrap items-end gap-3">
        <div><label className="label">From</label><input type="date" name="from" defaultValue={ymd(from)} className="input" /></div>
        <div><label className="label">To</label><input type="date" name="to" defaultValue={ymd(to)} className="input" /></div>
        <button className="btn-primary">Run</button>
      </form>

      <section className="card mb-6 p-4">
        <h2 className="mb-2 font-bold">Monthly MAR printouts</h2>
        <div className="flex flex-wrap gap-2">
          {residents.map((r) => <Link key={r.id} href={`/reports/mar/${r.id}?month=${month}`} className="btn-secondary btn-sm">{residentName(r)}</Link>)}
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4"><div className="label">Doses documented</div><div className="text-3xl font-bold">{admins.length}</div></div>
        <div className="card p-4"><div className="label">Missed (undocumented)</div><div className="text-3xl font-bold text-rose-600">{missed.length}</div></div>
        <div className="card p-4"><div className="label">Refused / held / other</div><div className="text-3xl font-bold text-amber-600">{exceptions.filter((e) => e.status !== "GIVEN").length}</div></div>
        <div className="card p-4"><div className="label">Given late</div><div className="text-3xl font-bold text-amber-600">{exceptions.filter((e) => e.late && e.status === "GIVEN").length}</div></div>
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
                <td className="td">{a.user.initials}</td>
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
                <td className="td text-xs">{a.followUpResult ? `${a.followUpResult.toLowerCase().replace("_", " ")}${a.followUpNote ? `: ${a.followUpNote}` : ""}` : <Tag tone="amber">pending</Tag>}</td>
                <td className="td">{a.user.initials}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mb-8"><h2 className="mb-3 text-lg font-bold">{title}</h2>{children}</section>;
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
