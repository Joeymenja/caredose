import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome, HOME_TYPES } from "@/lib/homes";
import { injectionsDue } from "@/lib/queries";
import { ROLE_SHORT, type Role } from "@/lib/roles";
import { TRAINING_KINDS } from "@/lib/training";
import { INCIDENT_TYPES, MED_ERROR_TYPES } from "@/lib/incidents";
import { PrintButton } from "@/components/print-button";
import { Mark } from "@/components/logo";
import { addDays, fmtDate, fmtDateTime } from "@/lib/schedule";
import { CheckCircle2, AlertCircle } from "lucide-react";

/**
 * The "survey binder": everything a state surveyor or auditor typically asks for, compiled live from the records.
 * One click to print. Nothing to gather by hand.
 */
export default async function Binder() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const now = new Date();
  const d30 = addDays(now, -30), d90 = addDays(now, -90);

  const residents = await db.resident.findMany({ where: { homeId, status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } });
  const staff = await db.user.findMany({ where: { active: true, role: { not: "VIEWER" }, homes: { some: { homeId } } }, include: { trainings: { orderBy: { completedAt: "desc" } } }, orderBy: { name: "asc" } });
  const medErrors = await db.incident.findMany({ where: { type: "MED_ERROR", occurredAt: { gte: d90 }, resident: { homeId } }, include: { resident: true }, orderBy: { occurredAt: "desc" } });
  const incidents = await db.incident.findMany({ where: { type: { not: "MED_ERROR" }, occurredAt: { gte: d90 }, resident: { homeId } }, include: { resident: true }, orderBy: { occurredAt: "desc" } });
  const counts = await db.shiftCount.findMany({ where: { createdAt: { gte: d30 }, lines: { some: { order: { resident: { homeId } } } } }, include: { outgoing: true, incoming: true }, orderBy: { createdAt: "desc" } });
  const refusals = await db.administration.groupBy({ by: ["residentId"], where: { status: "REFUSED", voidedAt: null, recordedAt: { gte: d30 }, resident: { homeId } }, _count: true });
  const prnPsych = await db.administration.findMany({ where: { scheduledFor: null, status: "GIVEN", voidedAt: null, recordedAt: { gte: d30 }, order: { psychotropic: true, type: "PRN" }, resident: { homeId } }, include: { order: true, resident: true }, orderBy: { recordedAt: "desc" } });
  const changes = await db.medOrder.findMany({ where: { changedAt: { gte: d30 }, resident: { homeId } }, include: { resident: true, acks: true }, orderBy: { changedAt: "desc" } });
  const injections = await injectionsDue(homeId);
  const unsigned = await db.administration.count({ where: { status: "GIVEN", rightsChecked: false, scheduledFor: { not: null }, recordedAt: { gte: d30 }, resident: { homeId } } });

  const required = Object.entries(TRAINING_KINDS).filter(([, m]) => m.required);
  const trainingGaps = staff.flatMap((s) => required.filter(([k]) => { const r = s.trainings.find((t) => t.kind === k); return !r || (r.expiresAt && r.expiresAt < now); }).map(([k]) => `${s.name.split(",")[0]}: ${TRAINING_KINDS[k].label}`));
  const openMedErrors = medErrors.filter((m) => m.status === "OPEN" || !m.prescriberResponse);
  const countIssues = counts.filter((c) => c.discrepancies > 0).length;
  const overdueInj = injections.filter((i) => i.daysLeft < 0);
  const staffIds = new Set(staff.filter((s) => s.role !== "ADMIN").map((s) => s.id));
  const unacked = changes.filter((c) => [...staffIds].some((id) => !c.acks.some((a) => a.userId === id && a.ackAt >= c.changedAt))).length;

  const checks: [boolean, string][] = [
    [trainingGaps.length === 0, trainingGaps.length ? `${trainingGaps.length} staff training gap${trainingGaps.length > 1 ? "s" : ""}` : "All staff training current"],
    [openMedErrors.length === 0, openMedErrors.length ? `${openMedErrors.length} medication error${openMedErrors.length > 1 ? "s" : ""} missing prescriber follow-up` : "Every medication error has prescriber follow-up"],
    [countIssues === 0 && counts.length > 0, counts.length === 0 ? "No controlled counts recorded in 30 days" : countIssues ? `${countIssues} controlled count${countIssues > 1 ? "s" : ""} with discrepancies` : `${counts.length} controlled counts, all matched`],
    [overdueInj.length === 0, overdueInj.length ? `${overdueInj.length} overdue long-acting injection${overdueInj.length > 1 ? "s" : ""}` : "Injections on schedule"],
    [unacked === 0, unacked ? `${unacked} med change${unacked > 1 ? "s" : ""} not yet read by every staff member` : "Every med change acknowledged by all staff"],
    [unsigned === 0, unsigned ? `${unsigned} doses signed without the rights check` : "Rights check completed on every dose"],
  ];
  const ready = checks.filter(([ok]) => ok).length;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="no-print mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow mb-1.5">{home?.name}</div>
          <h1 className="text-3xl font-semibold">Survey binder</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">Everything a surveyor usually asks for, compiled live from your records. Print it, or walk them through it on screen.</p>
        </div>
        <PrintButton />
      </div>

      <div className="card mb-8 p-6 print:hidden">
        <div className="mb-3 flex items-baseline gap-3">
          <h2 className="text-xl font-semibold">Readiness</h2>
          <span className={`text-sm font-extrabold ${ready === checks.length ? "text-brand-700" : "text-clay-600"}`}>{ready} of {checks.length} looking good</span>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {checks.map(([ok, text]) => (
            <li key={text} className="flex items-center gap-2 text-sm">
              {ok ? <CheckCircle2 size={18} className="text-brand-600" /> : <AlertCircle size={18} className="text-clay-600" />}
              <span className={ok ? "text-slate-700" : "font-bold text-slate-900"}>{text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card space-y-10 p-8 print:border-0 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Survey binder · generated {fmtDateTime(now)}</div>
            <div className="text-3xl font-semibold">{home?.name}</div>
            <div className="text-sm text-slate-700">{HOME_TYPES[home?.type ?? "OTHER"]?.label} · License {home?.licenseNumber || "—"} · {home?.address}</div>
            <div className="text-sm text-slate-700">{residents.length} residents · {home?.beds} licensed beds · {staff.length} staff</div>
          </div>
          <Mark size={36} />
        </div>

        <Part n={1} title="Residents and medication records">
          <table className="w-full text-sm">
            <thead><Tr h={["Resident", "Room", "Admitted", "Legal status", "Records"]} /></thead>
            <tbody className="divide-y divide-slate-100">
              {residents.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 font-bold">{r.firstName} {r.lastName}</td><td>{r.room}</td><td>{fmtDate(r.admittedAt)}</td><td>{r.legalStatus}</td>
                  <td className="no-print space-x-2 text-xs font-bold text-brand-700"><Link href={`/reports/mar/${r.id}`}>MAR</Link><Link href={`/residents/${r.id}/med-list`}>Med list</Link><Link href={`/reports/psych/${r.id}`}>Psych summary</Link><Link href={`/residents/${r.id}/face-sheet`}>Face sheet</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Part>

        <Part n={2} title="Staff qualifications">
          <table className="w-full text-xs">
            <thead><Tr h={["Staff", ...required.map(([, m]) => m.label)]} /></thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((s) => (
                <tr key={s.id}>
                  <td className="py-1.5"><b>{s.name}</b> <span className="text-slate-500">{ROLE_SHORT[s.role as Role]}</span></td>
                  {required.map(([k]) => {
                    const r = s.trainings.find((t) => t.kind === k);
                    const bad = !r || (r.expiresAt && r.expiresAt < now);
                    return <td key={k} className={bad ? "font-extrabold text-rose-700" : ""}>{!r ? "MISSING" : r.expiresAt ? `${bad ? "EXPIRED " : ""}${fmtDate(r.expiresAt)}` : fmtDate(r.completedAt)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Part>

        <Part n={3} title="Medication error log (90 days)">
          {medErrors.length === 0 ? <None /> : (
            <table className="w-full text-sm">
              <thead><Tr h={["Date", "Resident", "Error", "Prescriber notified", "Prescriber's instructions", "Status"]} /></thead>
              <tbody className="divide-y divide-slate-100">
                {medErrors.map((m) => (
                  <tr key={m.id}><td className="py-1.5">{fmtDate(m.occurredAt)}</td><td>{m.resident.firstName} {m.resident.lastName}</td><td>{MED_ERROR_TYPES[m.errorType ?? ""] ?? "—"}</td><td>{m.prescriberNotified ? fmtDateTime(m.prescriberNotified) : <b className="text-rose-700">No</b>}</td><td className="text-xs">{m.prescriberResponse || <b className="text-rose-700">Missing</b>}</td><td>{m.status.toLowerCase()}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Part>

        <Part n={4} title="Incident log (90 days)">
          {incidents.length === 0 ? <None /> : (
            <table className="w-full text-sm">
              <thead><Tr h={["Date", "Resident", "Type", "Summary", "Notified", "Status"]} /></thead>
              <tbody className="divide-y divide-slate-100">
                {incidents.map((i) => (
                  <tr key={i.id}><td className="py-1.5 whitespace-nowrap">{fmtDate(i.occurredAt)}</td><td>{i.resident.firstName} {i.resident.lastName}</td><td>{INCIDENT_TYPES[i.type]}</td><td className="text-xs">{i.description.slice(0, 110)}{i.description.length > 110 ? "…" : ""}</td><td className="text-xs">{[i.physicianNotified && "prescriber", i.familyNotified && "family"].filter(Boolean).join(", ") || "—"}</td><td>{i.status.toLowerCase()}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Part>

        <Part n={5} title="Controlled substance counts (30 days)">
          {counts.length === 0 ? <None text="No counts recorded. Counts should happen whenever the med keys change hands." /> : (
            <table className="w-full text-sm">
              <thead><Tr h={["When", "Counted by", "Witness", "Result"]} /></thead>
              <tbody className="divide-y divide-slate-100">
                {counts.map((c) => <tr key={c.id}><td className="py-1.5">{fmtDateTime(c.createdAt)}</td><td>{c.outgoing.name}</td><td>{c.incoming.name}</td><td className={c.discrepancies ? "font-bold text-rose-700" : ""}>{c.discrepancies ? `${c.discrepancies} discrepancies${c.note ? `: ${c.note}` : ""}` : "Matched"}</td></tr>)}
              </tbody>
            </table>
          )}
        </Part>

        <Part n={6} title="Refusals and psychotropic PRN use (30 days)">
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-xs font-extrabold uppercase text-slate-500">Refusals by resident</div>
              {refusals.length === 0 ? <None /> : <ul className="text-sm">{refusals.sort((a, b) => b._count - a._count).map((r) => { const res = residents.find((x) => x.id === r.residentId); return <li key={r.residentId}>{res?.firstName} {res?.lastName}: <b>{r._count}</b></li>; })}</ul>}
            </div>
            <div>
              <div className="mb-1 text-xs font-extrabold uppercase text-slate-500">PRN psychotropics</div>
              {prnPsych.length === 0 ? <None /> : <ul className="space-y-0.5 text-xs">{prnPsych.slice(0, 15).map((p) => <li key={p.id}>{fmtDate(p.recordedAt)} · {p.resident.firstName} · {p.order.drugName.split(" (")[0]} · {p.prnBefore != null ? `${p.prnBefore}→${p.prnAfter ?? "?"}/10` : ""} {p.followUpResult ? p.followUpResult.toLowerCase().replace("_", " ") : "follow-up pending"}</li>)}</ul>}
            </div>
          </div>
        </Part>

        <Part n={7} title="Medication changes and staff acknowledgement (30 days)">
          {changes.length === 0 ? <None /> : (
            <table className="w-full text-sm">
              <thead><Tr h={["Date", "Resident", "Change", "Staff who read it"]} /></thead>
              <tbody className="divide-y divide-slate-100">
                {changes.map((c) => {
                  const read = new Set(c.acks.filter((a) => a.ackAt >= c.changedAt).map((a) => a.userId));
                  const n = [...staffIds].filter((id) => read.has(id)).length;
                  return <tr key={c.id}><td className="py-1.5 whitespace-nowrap">{fmtDate(c.changedAt)}</td><td>{c.resident.firstName}</td><td className="text-xs">{c.drugName.split(" (")[0]}: {c.changeSummary}</td><td className={n < staffIds.size ? "font-bold text-clay-700" : ""}>{n} of {staffIds.size}</td></tr>;
                })}
              </tbody>
            </table>
          )}
        </Part>

        <Part n={8} title="Long-acting injection schedule">
          {injections.length === 0 ? <None /> : (
            <ul className="text-sm">{injections.map((i) => <li key={i.order.id}>{i.resident.firstName} {i.resident.lastName} · {i.order.drugName} every {i.interval} days · last {i.last ? fmtDate(i.last) : "—"} · next <b className={i.daysLeft < 0 ? "text-rose-700" : ""}>{fmtDate(i.due)}</b></li>)}</ul>
          )}
        </Part>
      </div>
    </div>
  );
}

function Part({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid-page">
      <h2 className="mb-3 flex items-baseline gap-2 text-xl font-semibold"><span className="text-sm font-extrabold text-brand-600">{n}.</span>{title}</h2>
      {children}
    </section>
  );
}

function Tr({ h }: { h: string[] }) {
  return <tr className="border-b border-slate-300 text-left text-[11px] uppercase tracking-wider text-slate-500">{h.map((x) => <th key={x} className="py-1.5 pr-2">{x}</th>)}</tr>;
}

function None({ text = "None in this period." }: { text?: string }) {
  return <p className="text-sm text-slate-500">{text}</p>;
}
