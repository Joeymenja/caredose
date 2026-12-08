import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getActiveHome } from "@/lib/homes";
import { getCatchUp } from "@/lib/catchup";
import { db } from "@/lib/db";
import { signInProblems } from "@/lib/security-alerts";
import { can } from "@/lib/roles";
import { FacilityDashboard } from "./facility-dashboard";
import { AckButton } from "@/components/record-dose";
import { residentName } from "@/components/ui";
import { fmtDateTime, fmtTime } from "@/lib/schedule";
import { ClipboardCheck, ArrowRight, BellRing, CircleAlert, Pill, Luggage, MessageSquareText, KeyRound, TriangleAlert, Ban } from "lucide-react";

const RESULT = { EFFECTIVE: "helped", PARTIAL: "helped a little", NOT_EFFECTIVE: "didn't help" } as Record<string, string>;
const short = (d: string) => d.split(" (")[0];

/** "Since you were last here": the first screen after picking a house. */
export default async function CatchUp() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  if (!home) return null;
  const c = await getCatchUp(user, home.id);
  const sec = can(user.role, "viewAudit") ? await signInProblems() : null;
  const unchecked = await db.medOrder.findMany({ where: { verifiedAt: null, status: { not: "DISCONTINUED" }, resident: { homeId: home.id, status: { not: "DISCHARGED" } } }, include: { resident: true, createdBy: true }, orderBy: { createdAt: "asc" } });
  const nothing = !c.acks.length && !c.missed.length && !c.prns.length && !c.notTaken.length && !c.passes.length && !c.notes.length && !c.incidents.length && !unchecked.length;
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-4 rounded-m3-xl bg-slate-100 p-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] leading-9 font-normal">{hello}, {user.name.split(" ")[0]}</h1>
          <p className="mt-1 text-sm text-slate-700">Here&apos;s what happened in {home.name} since {fmtDateTime(c.since)}. {c.acks.length ? "Read the changes first." : ""}</p>
        </div>
        <Link href="/pass" className="btn-primary">Go to residents <ArrowRight size={18} /></Link>
      </div>

      {can(user.role, "manageTraining") && <FacilityDashboard user={user} />}

      <div className="grid gap-3 lg:grid-cols-2">
        {c.acks.length > 0 && (
          <Card tone="attention" icon={<BellRing size={18} />} title={`${c.acks.length} order change${c.acks.length > 1 ? "s" : ""} to read`} wide>
            <ul className="space-y-2">
              {c.acks.map((a) => (
                <li key={a.id} className="rounded-m3-md bg-paper/80 px-3 py-2.5">
                  <div className="font-semibold">{residentName(a.resident)} · {a.drugName} {a.strength}</div>
                  <div className="text-sm text-slate-700">{a.changeSummary}{a.prescriber ? ` · ${a.prescriber}` : ""} · {fmtDateTime(a.changedAt)}</div>
                </li>
              ))}
            </ul>
            <div className="mt-3"><AckButton orderIds={c.acks.map((a) => a.id)} label={c.acks.length > 1 ? `I've read all ${c.acks.length}` : "I've read it"} className="btn bg-clay-600 text-white hover:bg-clay-700" /></div>
          </Card>
        )}

        {c.missed.length > 0 && (
          <Card tone="error" icon={<CircleAlert size={18} />} title={`${c.missed.length} dose${c.missed.length > 1 ? "s" : ""} never signed`} wide>
            <p className="mb-2 text-sm">Not marked taken or not taken. If it was given, the person who gave it can add a late entry with a reason on the resident&apos;s screen. Otherwise report it as a med error.</p>
            <ul className="divide-y divide-rose-200/70">
              {c.missed.slice(0, 8).map((m) => (
                <li key={m.order.id + m.time.toISOString()} className="flex flex-wrap items-center gap-x-3 py-2 text-sm">
                  <span className="w-36 font-semibold tabular-nums">{fmtDateTime(m.time)}</span>
                  <span className="flex-1">{residentName(m.order.resident)} · {short(m.order.drugName)} {m.order.strength}</span>
                  <Link href={`/pass/${m.order.residentId}`} className="font-semibold underline">Open</Link>
                </li>
              ))}
            </ul>
            {c.missed.length > 8 && <div className="mt-1 text-xs">And {c.missed.length - 8} more. See Reports for the full list.</div>}
            <div className="mt-3"><Link href="/incidents/new?type=MED_ERROR" className="btn-sm btn bg-rose-700 text-white hover:bg-rose-800">Report a med error</Link></div>
          </Card>
        )}

        {sec && (sec.locked.length > 0 || sec.failed >= 5) && (
          <Card tone="error" icon={<TriangleAlert size={18} />} title="Sign-in problems" wide>
            <p className="text-sm text-slate-800">
              {sec.failed} failed sign-in{sec.failed === 1 ? "" : "s"} in the last 24 hours.
              {sec.locked.length > 0 && <> Locked right now: {sec.locked.map((u) => u.name).join(", ")}.</>} If nobody expected this, check the <Link href="/admin/audit" className="font-medium underline">audit trail</Link>.
            </p>
          </Card>
        )}
        {unchecked.length > 0 && (
          <Card tone="attention" icon={<ClipboardCheck size={18} />} title={`${unchecked.length} new med${unchecked.length > 1 ? "s need" : " needs"} a second check`} wide>
            <ul className="space-y-1 text-sm">
              {unchecked.slice(0, 6).map((o) => (
                <li key={o.id}><Link href={`/residents/${o.residentId}/orders/${o.id}`} className="font-medium underline">{o.resident.firstName}: {o.drugName} {o.strength}</Link> <span className="text-slate-600">entered by {o.createdBy?.name ?? "?"}{o.createdById === user.id ? " (you, so someone else checks it)" : ""}</span></li>
              ))}
            </ul>
          </Card>
        )}
        <Card icon={<KeyRound size={18} />} title={c.keys ? `The med keys are with ${c.keys.user.id === user.id ? "you" : c.keys.user.name}` : "No key count yet"}>
          <p className="text-sm text-slate-700">
            {c.keys ? <>Counted {fmtDateTime(c.keys.at)}, handed over by {c.keys.from.name}{c.keys.discrepancies ? <b className="text-rose-800"> with {c.keys.discrepancies} count off</b> : ", everything matched"}.</> : "Count the controlled meds together when the keys change hands."}
          </p>
          {c.keys?.user.id !== user.id && <Link href="/keys" className="btn-tonal btn-sm mt-3">Count and take the keys</Link>}
        </Card>

        {c.prns.length > 0 && (
          <Card icon={<Pill size={18} />} title={`${c.prns.length} PRN${c.prns.length > 1 ? "s" : ""} given`}>
            <ul className="space-y-1.5 text-sm">
              {c.prns.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <b>{p.resident.firstName}</b> · {short(p.order.drugName)} at {fmtTime(p.recordedAt)} by {p.user.initials}{p.reason ? ` for ${p.reason.toLowerCase()}` : ""}.{" "}
                  {p.followUpResult ? <span className="text-slate-700">It {RESULT[p.followUpResult]}{p.prnBefore != null && p.prnAfter != null ? ` (${p.prnBefore} to ${p.prnAfter})` : ""}.</span> : <span className="font-semibold text-clay-700">Follow-up still open.</span>}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {c.notTaken.length > 0 && (
          <Card icon={<Ban size={18} />} title={`${c.notTaken.length} dose${c.notTaken.length > 1 ? "s" : ""} not taken`}>
            <ul className="space-y-1.5 text-sm">
              {c.notTaken.slice(0, 6).map((a) => (
                <li key={a.id}><b>{a.resident.firstName}</b> · {short(a.order.drugName)} {fmtTime(a.scheduledFor!)} · {a.status.toLowerCase()}{a.reason ? `: ${a.reason}` : ""}{a.reofferAt && !a.reofferClosedAt ? <span className="font-semibold text-clay-700"> · re-offer at {fmtTime(a.reofferAt)}</span> : ""}</li>
              ))}
            </ul>
          </Card>
        )}

        {c.passes.length > 0 && (
          <Card icon={<Luggage size={18} />} title="Home passes">
            <ul className="space-y-1.5 text-sm">
              {c.passes.map((p) => (
                <li key={p.id}>
                  <b>{residentName(p.resident)}</b>{" "}
                  {p.returnedAt ? <>came back {fmtDateTime(p.returnedAt)}{p.inBy ? `, checked in by ${p.inBy.name}` : ""}.</> : <>is out at {p.destination}, back {fmtDateTime(p.expectedReturn)}. {p.meds.length} med{p.meds.length === 1 ? "" : "s"} sent, counted by {p.outBy.name}.</>}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {c.incidents.length > 0 && (
          <Card icon={<TriangleAlert size={18} />} title={`${c.incidents.length} incident${c.incidents.length > 1 ? "s" : ""}`}>
            <ul className="space-y-1.5 text-sm">
              {c.incidents.map((i) => (
                <li key={i.id}><Link className="underline" href={`/incidents/${i.id}`}>{residentName(i.resident)} · {i.type.replace("_", " ").toLowerCase()}</Link> · {fmtDateTime(i.occurredAt)} · {i.status === "OPEN" ? "open" : "closed"}</li>
              ))}
            </ul>
          </Card>
        )}

        {c.notes.length > 0 && (
          <Card tone="info" icon={<MessageSquareText size={18} />} title="Notes from staff" wide>
            <ul className="space-y-2.5">
              {c.notes.map((n) => (
                <li key={n.id} className="text-[15px] leading-6">
                  <div className="text-xs font-semibold text-sky-900">{n.user.name} · {fmtDateTime(n.createdAt)}{n.resident ? ` · about ${n.resident.firstName}` : ""}{n.priority === "HIGH" ? " · important" : ""}</div>
                  {n.body}
                </li>
              ))}
            </ul>
            <Link href="/notes" className="btn-text btn-sm mt-2">Leave a note</Link>
          </Card>
        )}

        {nothing && <Card title="All quiet" wide><p className="text-sm text-slate-700">Nothing changed while you were away. Go to residents to see what&apos;s due.</p></Card>}
      </div>
    </>
  );
}

function Card({ title, icon, children, tone = "plain", wide = false }: { title: string; icon?: React.ReactNode; children: React.ReactNode; tone?: "plain" | "attention" | "error" | "info"; wide?: boolean }) {
  const t = {
    plain: "bg-slate-100 text-slate-900",
    attention: "bg-clay-50 text-slate-900 ring-2 ring-clay-600",
    error: "bg-rose-50 text-rose-950",
    info: "bg-sky-50 text-sky-950",
  }[tone];
  return (
    <section className={`rounded-m3-lg p-5 ${t} ${wide ? "lg:col-span-2" : ""}`}>
      <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">{icon}{title}</h2>
      {children}
    </section>
  );
}
