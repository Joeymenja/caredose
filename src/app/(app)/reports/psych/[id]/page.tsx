import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertResidentAccess } from "@/lib/homes";
import { PrintHeader } from "@/components/print-header";
import { PrintButton } from "@/components/print-button";
import { Sparkline } from "@/components/sparkline";
import { addDays, fmtDate, fmtDateTime, slotsForDay, startOfDay } from "@/lib/schedule";
import { ArrowLeft } from "lucide-react";

/**
 * One page to bring to a psychiatry appointment: did they take their meds, what did they refuse and why,
 * how often PRNs were needed and whether they helped, behavior events, injections, and weight.
 */
export default async function PsychReport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const days = Math.min(90, Math.max(7, Number((await searchParams).days) || 30));
  try { await assertResidentAccess(user, id); } catch { notFound(); }
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const now = new Date();
  const from = addDays(startOfDay(now), -days + 1);

  const orders = await db.medOrder.findMany({ where: { residentId: id, OR: [{ endDate: null }, { endDate: { gte: from } }] }, orderBy: [{ psychotropic: "desc" }, { drugName: "asc" }] });
  const admins = await db.administration.findMany({ where: { residentId: id, voidedAt: null, recordedAt: { gte: from } }, include: { user: true }, orderBy: { recordedAt: "asc" } });
  const incidents = await db.incident.findMany({ where: { residentId: id, occurredAt: { gte: from } }, orderBy: { occurredAt: "desc" } });
  const vitals = await db.vitalSign.findMany({ where: { residentId: id, takenAt: { gte: addDays(now, -90) } }, orderBy: { takenAt: "asc" } });
  const notes = await db.shiftNote.findMany({ where: { residentId: id, createdAt: { gte: from } }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 8 });

  const scheduled = orders.filter((o) => o.type === "SCHEDULED").map((o) => {
    let due = 0;
    for (let d = new Date(from); d <= now; d = addDays(d, 1)) due += slotsForDay(o, d).filter((t) => t <= now).length;
    const mine = admins.filter((a) => a.orderId === o.id && a.scheduledFor);
    const taken = mine.filter((a) => a.status === "GIVEN").length;
    const away = mine.filter((a) => a.status === "AWAY").length;
    const refused = mine.filter((a) => a.status === "REFUSED");
    const held = mine.filter((a) => a.status === "HELD").length;
    const base = due - away;
    return { o, due, taken, away, refused, held, pct: base > 0 ? Math.round((taken / base) * 100) : null };
  }).filter((x) => x.due > 0);
  const prns = orders.filter((o) => o.type === "PRN").map((o) => {
    const uses = admins.filter((a) => a.orderId === o.id && a.status === "GIVEN");
    const rated = uses.filter((u) => u.prnBefore != null && u.prnAfter != null);
    const avgBefore = rated.length ? rated.reduce((s, u) => s + u.prnBefore!, 0) / rated.length : null;
    const avgAfter = rated.length ? rated.reduce((s, u) => s + u.prnAfter!, 0) / rated.length : null;
    const helped = uses.filter((u) => u.followUpResult === "EFFECTIVE").length;
    return { o, uses, avgBefore, avgAfter, helped };
  }).filter((x) => x.uses.length > 0);
  const injections = orders.filter((o) => o.type === "INJECTION").map((o) => ({ o, shots: admins.filter((a) => a.orderId === o.id) }));
  const psychAdh = scheduled.filter((s) => s.o.psychotropic && s.pct != null);
  const overall = psychAdh.length ? Math.round(psychAdh.reduce((s, x) => s + (x.pct ?? 0), 0) / psychAdh.length) : null;
  const weights = vitals.filter((v) => v.weight != null);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link href="/reports" className="mr-auto inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> Reports</Link>
        {[14, 30, 60, 90].map((d) => <Link key={d} href={`?days=${d}`} className={d === days ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{d} days</Link>)}
        <PrintButton />
      </div>
      <div className="card p-8 print:border-0 print:p-0 print:shadow-none">
        <PrintHeader title="Psychiatric medication summary" r={r} subtitle={`${fmtDate(from)} – ${fmtDate(now)} (${days} days) · Prescriber: ${r.psychiatrist || r.physician} · ${r.diagnoses}`} />

        <div className="mb-6 grid grid-cols-3 gap-3">
          <Box label="Psych med adherence" value={overall == null ? "—" : `${overall}%`} hint="doses taken ÷ doses due, not counting time away" />
          <Box label="Refusals" value={String(scheduled.reduce((s, x) => s + x.refused.length, 0))} hint="all scheduled meds" />
          <Box label="PRN doses" value={String(prns.reduce((s, x) => s + x.uses.length, 0))} hint={`${incidents.filter((i) => i.type === "BEHAVIOR").length} behavior incidents`} />
        </div>

        <H>Scheduled medications</H>
        <table className="mb-6 w-full text-sm">
          <thead><tr className="border-b border-slate-300 text-left text-[11px] uppercase tracking-wider text-slate-500"><th className="py-1.5">Medication</th><th>Taken</th><th>Refused</th><th>Held</th><th>Away</th><th className="w-40">Adherence</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {scheduled.map((s) => (
              <tr key={s.o.id}>
                <td className="py-2"><b>{s.o.drugName}</b> {s.o.strength} <span className="text-slate-500">{s.o.frequencyText.toLowerCase()}</span>{s.o.psychotropic && <span className="ml-1 rounded bg-violet-100 px-1 text-[10px] font-bold text-violet-800">PSYCH</span>}</td>
                <td>{s.taken}/{s.due - s.away}</td><td className={s.refused.length ? "font-bold text-orange-700" : ""}>{s.refused.length}</td><td>{s.held}</td><td>{s.away}</td>
                <td>{s.pct == null ? "—" : (
                  <div className="flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full ${s.pct >= 90 ? "bg-brand-500" : s.pct >= 75 ? "bg-amber-500" : "bg-rose-500"}`} style={{ width: `${s.pct}%` }} /></div><b className="w-9 text-right">{s.pct}%</b></div>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {scheduled.some((s) => s.refused.length) && (
          <>
            <H>What the resident said when refusing</H>
            <ul className="mb-6 space-y-1 text-sm">
              {scheduled.flatMap((s) => s.refused.map((a) => ({ a, o: s.o }))).sort((x, y) => y.a.recordedAt.getTime() - x.a.recordedAt.getTime()).slice(0, 12).map(({ a, o }) => (
                <li key={a.id}><span className="text-slate-500">{fmtDateTime(a.scheduledFor ?? a.recordedAt)}</span> · <b>{o.drugName.split(" (")[0]}</b> · {a.reason}{a.note ? ` (${a.note})` : ""}</li>
              ))}
            </ul>
          </>
        )}

        <H>As-needed (PRN) use</H>
        {prns.length === 0 ? <p className="mb-6 text-sm text-slate-500">No PRN doses in this period.</p> : (
          <div className="mb-6 space-y-4">
            {prns.map((p) => (
              <div key={p.o.id}>
                <div className="text-sm"><b>{p.o.drugName}</b> {p.o.strength} for {p.o.indication.toLowerCase()} · used <b>{p.uses.length}×</b>{p.avgBefore != null && <> · average intensity <b>{p.avgBefore.toFixed(1)} → {p.avgAfter!.toFixed(1)}</b> out of 10</>} · helped {p.helped}/{p.uses.length}</div>
                <ul className="ml-4 mt-1 list-disc text-xs text-slate-700">
                  {p.uses.slice(-6).reverse().map((u) => <li key={u.id}>{fmtDateTime(u.recordedAt)}: {u.reason}{u.prnBefore != null && ` (${u.prnBefore}${u.prnAfter != null ? `→${u.prnAfter}` : ""}/10)`}{u.followUpNote ? `. After: ${u.followUpNote}` : ""}</li>)}
                </ul>
              </div>
            ))}
          </div>
        )}

        {injections.length > 0 && (
          <>
            <H>Long-acting injections</H>
            <ul className="mb-6 text-sm">
              {injections.map(({ o, shots }) => (
                <li key={o.id}><b>{o.drugName}</b> {o.strength} every {o.injectionDays} days · {shots.length ? shots.map((s) => `${fmtDate(s.recordedAt)} ${s.status === "GIVEN" ? `(${s.injectionSite})` : `(${s.status.toLowerCase()})`}`).join(", ") : "none recorded in this period"}</li>
              ))}
            </ul>
          </>
        )}

        <div className="mb-6 grid gap-6 sm:grid-cols-2">
          <div>
            <H>Weight (90 days)</H>
            {weights.length >= 2 ? (
              <div className="text-sm">
                <Sparkline label="Weight" unit="lb" points={weights.map((w) => ({ t: w.takenAt, v: w.weight! }))} />
                <div className="mt-1 text-slate-600">{weights[0].weight} → <b>{weights[weights.length - 1].weight} lb</b> ({(weights[weights.length - 1].weight! - weights[0].weight!) >= 0 ? "+" : ""}{(weights[weights.length - 1].weight! - weights[0].weight!).toFixed(1)} lb)</div>
              </div>
            ) : <p className="text-sm text-slate-500">Not enough weights recorded.</p>}
          </div>
          <div>
            <H>Incidents</H>
            {incidents.length === 0 ? <p className="text-sm text-slate-500">None.</p> : (
              <ul className="space-y-1 text-sm">{incidents.map((i) => <li key={i.id}><span className="text-slate-500">{fmtDate(i.occurredAt)}</span> · <b>{i.type.replace("_", " ").toLowerCase()}</b> · {i.description.slice(0, 90)}{i.description.length > 90 ? "…" : ""}</li>)}</ul>
            )}
          </div>
        </div>

        {notes.length > 0 && (
          <>
            <H>Staff observations</H>
            <ul className="mb-6 space-y-1 text-sm">{notes.map((n) => <li key={n.id}><span className="text-slate-500">{fmtDate(n.createdAt)} ({n.user.initials})</span> · {n.body}</li>)}</ul>
          </>
        )}

        <div className="mt-8 grid grid-cols-2 gap-8 border-t border-slate-300 pt-6 text-sm">
          <div>Prescriber notes / changes:<div className="mt-10 border-b border-slate-400" /><div className="mt-8 border-b border-slate-400" /></div>
          <div>Prescriber signature &amp; date:<div className="mt-10 border-b border-slate-400" /></div>
        </div>
      </div>
    </div>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 text-base font-semibold text-slate-900">{children}</h2>;
}

function Box({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{label}</div>
      <div className="text-3xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>{value}</div>
      <div className="text-[11px] text-slate-500">{hint}</div>
    </div>
  );
}
