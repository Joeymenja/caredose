import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, medTrainingStatus } from "@/lib/auth";
import { can } from "@/lib/roles";
import { db } from "@/lib/db";
import { getResidentPass, pendingAcks, openReoffers } from "@/lib/queries";
import { ResidentBar } from "@/components/resident-bar";
import { residentBarProps } from "@/lib/resident-bar";
import { CardScanner } from "@/components/card-scanner";
import { PassProvider, AssistCheck, QuickDose, TookAll, DismissReoffer } from "@/components/quick-dose";
import { assertResidentAccess, HOME_TYPES } from "@/lib/homes";
import { Avatar, StatusBadge, Tag, residentName, Banner, Empty } from "@/components/ui";
import { RecordDose, FollowUpForm, VoidButton, AckButton } from "@/components/record-dose";
import { age, fmtDateTime, fmtTime, PASS_WINDOW_MIN, vitalsSummary, VITAL_LABELS } from "@/lib/schedule";
import { HIGH_ALERT } from "@/lib/high-alert";
import { ArrowLeft, AlertOctagon, BellRing, Syringe, Luggage, Eye, MessageCircleHeart, RotateCcw, CalendarClock } from "lucide-react";

type Data = NonNullable<Awaited<ReturnType<typeof getResidentPass>>>;
type Sched = Data["scheduled"][number];

export default async function ResidentPass({ params }: { params: Promise<{ residentId: string }> }) {
  const user = await requireUser();
  const { residentId } = await params;
  try { await assertResidentAccess(user, residentId); } catch { notFound(); }
  const data = await getResidentPass(residentId);
  if (!data) notFound();
  const { resident: r, scheduled, prn, injections, activePass } = data;
  const training = await medTrainingStatus(user);
  const canGive = can(user.role, "administer") && r.status !== "DISCHARGED" && training.ok;
  const acks = await pendingAcks(user.id, r.homeId, r.id);
  const ackIds = new Set(acks.map((a) => a.id));
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const appts = await db.calendarEvent.findMany({ where: { residentId: r.id, cancelledAt: null, startsAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 86400000) } }, orderBy: { startsAt: "asc" } });
  const ht = HOME_TYPES[r.home?.type ?? "OTHER"];
  const onPass = !!activePass;
  const alerts = [...new Set(r.orders.map((o) => o.highAlert).filter(Boolean) as string[])];

  const now = scheduled.filter((s) => s.state === "DUE" || s.state === "LATE");
  const later = scheduled.filter((s) => s.state === "UPCOMING" || s.state === "ON_HOLD");
  const done = scheduled.filter((s) => !["DUE", "LATE", "UPCOMING", "ON_HOLD"].includes(s.state));

  const reoffers = r.homeId ? (await openReoffers(r.homeId)).filter((a) => a.residentId === r.id) : [];
  const needsFullForm = (o: Sched["order"]) => !!(o.requiredVitals || o.holdPulseBelow || o.holdSbpBelow || o.holdBgBelow);
  const blockedReason = (orderId: string) => (ackIds.has(orderId) ? "Read the change above first." : onPass ? "Out on a home pass." : undefined);
  const quick = (s: Sched) => (
    <QuickDose orderId={s.order.id} drug={s.order.drugName.split(" (")[0]} scheduledFor={s.time.toISOString()} late={s.state === "LATE"} disabledReason={blockedReason(s.order.id)} />
  );
  const tookAll = now.filter((s) => s.state === "DUE" && !needsFullForm(s.order) && !blockedReason(s.order.id)).map((s) => ({ orderId: s.order.id, drug: s.order.drugName.split(" (")[0], scheduledFor: s.time.toISOString() }));

  const doseProps = (s: Sched) => ({
    orderId: s.order.id,
    drug: s.order.drugName.split(" (")[0],
    scheduledFor: s.time.toISOString(),
    isPrn: false,
    requiredVitals: s.order.requiredVitals,
    canGive,
    late: s.state === "LATE",
    disabled: ackIds.has(s.order.id),
    disabledReason: ackIds.has(s.order.id) ? "Review the change above first" : onPass ? "Resident is on a home pass" : undefined,
    takenWord: ht.assistWord,
    selfAdmin: r.selfAdminLevel === "INDEPENDENT",
    userInitials: user.initials,
    onPass,
    holds: { pulse: s.order.holdPulseBelow, sbp: s.order.holdSbpBelow, bg: s.order.holdBgBelow },
  });

  return (
    <PassProvider selfAdmin={r.selfAdminLevel === "INDEPENDENT"} userId={user.id} initials={user.initials}>
      <Link href="/pass" className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> Everyone</Link>

      <ResidentBar r={residentBarProps(r)} />
      {/* Identity: confirm the right person before every pass */}
      <div id="resident-header" className="card mt-3 overflow-hidden">
        <div className="flex flex-wrap items-center gap-5 p-5">
          <div className="flex flex-col items-center gap-1">
            <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={104} />
            {!r.photo && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900" title="Add one on their profile so every staff member can match face to name">No photo on file</span>}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold">{residentName(r)}</h1>
            <div className="mt-0.5 text-sm text-slate-600">
              Room {r.room} · {age(r.dob)} years old · born {r.dob.toLocaleDateString("en-US")}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${r.allergies === "NKDA" ? "bg-slate-100 text-slate-700" : "bg-rose-600 text-white"}`}>
                {r.allergies === "NKDA" ? "No known allergies" : `Allergic: ${r.allergies}`}
              </span>
              {r.legalStatus !== "Voluntary" && <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-white">{r.legalStatus}</span>}
              {r.selfAdminLevel === "INDEPENDENT" && <span className="rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-extrabold text-sky-800">Self-administers</span>}
              {r.codeStatus !== "Full code" && <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-white">{r.codeStatus}</span>}
            </div>
          </div>
          <div className="no-print flex flex-col gap-2">
            <Link href={`/residents/${r.id}#meds`} className="btn-secondary btn-sm">Meds &amp; profile</Link>
            <Link href={`/reports/mar/${r.id}`} className="btn-secondary btn-sm">MAR</Link>
          </div>
        </div>
        {(r.psychiatrist || r.diagnoses) && (
          <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-xs text-slate-600">
            {r.diagnoses && <span><b className="text-slate-700">Dx:</b> {r.diagnoses}</span>}
            {r.psychiatrist && <span> · <b className="text-slate-700">Prescriber:</b> {r.psychiatrist}</span>}
          </div>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {appts.map((a) => (
          <div key={a.id} data-appt className="flex gap-3 rounded-m3-lg bg-sky-50 p-4 text-sm text-sky-900 ring-1 ring-sky-200">
            <CalendarClock size={18} className="mt-0.5 shrink-0" />
            <div><b className="font-medium">Today at {fmtTime(a.startsAt)}: {a.title}</b>{a.location ? ` at ${a.location}` : ""}{a.transport ? ` · ${a.transport}` : ""}. {a.notes || "If they'll be out during a med time, plan the dose before they leave."}</div>
          </div>
        ))}
        {r.passNotes && (
          <div className="card-filled flex gap-3 p-4 text-sm text-slate-800">
            <MessageCircleHeart size={18} className="mt-0.5 shrink-0 text-brand-700" />
            <div><b className="font-medium">How {r.preferredName || r.firstName} likes to take meds: </b>{r.passNotes}</div>
          </div>
        )}
        {canGive && (now.length > 0 || reoffers.length > 0 || prn.length > 0) && !onPass && <AssistCheck name={r.preferredName || r.firstName} photoHint={!!r.photo} />}
        {canGive && !onPass && <CardScanner name={r.preferredName || r.firstName} orders={r.orders.map((o) => ({ id: o.id, drug: `${o.drugName} ${o.strength}`, ndc: o.ndc }))} />}
        {activePass && (
          <Banner tone="sky">
            <div className="flex flex-wrap items-center gap-2">
              <Luggage size={16} />
              <b>Out on home pass</b> to {activePass.destination}, back {fmtDateTime(activePass.expectedReturn)}. Sent with: {activePass.meds.map((m) => `${m.order.drugName.split(" (")[0]} ×${m.qtySent}`).join(", ")}.
              <Link href={`/passes/${activePass.id}`} className="ml-auto font-extrabold underline">Check back in</Link>
            </div>
          </Banner>
        )}
        {!training.ok && <Banner tone="rose"><b>You can view but not sign.</b> Your medication assistance training is out of date.</Banner>}
        {acks.length > 0 && (
          <div className="rounded-2xl border border-clay-200 bg-clay-50 p-4">
            <div className="mb-2 flex items-center gap-2 font-extrabold text-clay-700"><BellRing size={16} /> Changed since you last looked</div>
            <ul className="space-y-2 text-sm">
              {acks.map((a) => (
                <li key={a.id} className="rounded-xl bg-white/70 px-3 py-2">
                  <div className="font-bold text-slate-900">{a.drugName} {a.strength} <span className="font-normal text-slate-500">· {fmtDateTime(a.changedAt)}</span></div>
                  <div className="text-slate-700">{a.changeSummary}</div>
                  {a.status !== "ACTIVE" && <div className="mt-0.5"><StatusBadge status={a.status} /></div>}
                </li>
              ))}
            </ul>
            <div className="mt-3"><AckButton orderIds={acks.map((a) => a.id)} label={acks.length > 1 ? `I've read all ${acks.length}` : "I've read this"} /></div>
          </div>
        )}
        {alerts.map((k) => (
          <div key={k} className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
            <AlertOctagon size={18} className="mt-0.5 shrink-0 text-amber-600" />
            <div><b>{HIGH_ALERT[k]?.label}: </b>{HIGH_ALERT[k]?.watch}</div>
          </div>
        ))}
      </div>

      <DoseGroup title="Now" subtitle={now.length ? "Due or overdue" : undefined} empty={later.length ? `Nothing due right now. Next at ${fmtTime(later[0].time)}.` : "Nothing due right now."}>
        {now.map((s) => <DoseCard key={key(s)} s={s} user={user} canGive={canGive}>{canGive && (needsFullForm(s.order) ? <RecordDose {...doseProps(s)} /> : quick(s))}</DoseCard>)}
      </DoseGroup>
      {canGive && tookAll.length > 1 && <div className="mt-3"><TookAll items={tookAll} /></div>}

      {reoffers.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 flex items-center gap-2 text-xl"><RotateCcw size={20} className="text-clay-700" /> Offer again</h2>
          <div className="space-y-3">
            {reoffers.map((a) => (
              <div key={a.id} className="card p-5">
                <DrugLine o={a.order} />
                <div className="text-sm text-slate-600">
                  {a.order.doseText} · not taken at {fmtTime(a.recordedAt)} ({a.reason}) by {a.user.initials} · re-offer {a.reofferAt! <= new Date() ? <b className="text-clay-700">now</b> : <>at {fmtTime(a.reofferAt!)}</>}
                </div>
                {canGive && !onPass && (
                  <div className="mt-3 flex flex-wrap items-start gap-3">
                    <QuickDose orderId={a.orderId} drug={a.order.drugName.split(" (")[0]} scheduledFor={a.scheduledFor?.toISOString() ?? null} reofferOf={a.id} disabledReason={ackIds.has(a.orderId) ? "Read the change above first." : undefined} />
                    <DismissReoffer adminId={a.id} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {prn.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">As needed (PRN)</h2>
          <div className="space-y-3">
            {prn.map(({ order: o, history, eligibility }) => {
              const pendingFu = history.filter((h) => h.status === "GIVEN" && h.followUpDueAt && !h.followUpAt);
              return (
                <div key={o.id} data-drug={o.drugName} className="card p-5">
                  <DrugLine o={o} />
                  <div className="text-sm text-slate-600">
                    {o.doseText} · {o.route} · {o.frequencyText}{o.prnMaxPerDay && <> · max {o.prnMaxPerDay} in 24h</>} · for {lc(o.indication)}
                  </div>
                  {o.instructions && <Instructions text={o.instructions} />}
                  {pendingFu.map((h) => (
                    <div key={h.id} className="mt-3 rounded-2xl border border-clay-200 bg-clay-50 p-4">
                      <div className="text-sm font-extrabold text-clay-700">
                        Did it help? Check {h.followUpDueAt! <= new Date() ? "is due now" : `at ${fmtTime(h.followUpDueAt!)}`}
                      </div>
                      <div className="text-xs text-clay-700/80">Given {fmtTime(h.recordedAt)} by {h.user.initials} · {h.reason}{h.prnBefore != null && <> · rated {h.prnBefore}/10 before</>}</div>
                      {canGive && <FollowUpForm adminId={h.id} before={h.prnBefore} />}
                    </div>
                  ))}
                  <div className="mt-3">
                    {ackIds.has(o.id) ? (
                      <p className="text-sm text-clay-700">Review the change above before giving.</p>
                    ) : eligibility.ok ? (
                      <RecordDose orderId={o.id} drug={o.drugName.split(" (")[0]} isPrn requiredVitals={o.requiredVitals} canGive={canGive} onPass={onPass} disabledReason="Resident is on a home pass" userInitials={user.initials} selfAdmin={r.selfAdminLevel === "INDEPENDENT"} />
                    ) : (
                      <p className="text-sm text-slate-600">
                        <span className="font-bold text-slate-800">Not yet.</span> {eligibility.reason}
                        {"nextAt" in eligibility && eligibility.nextAt && <> Next allowed at <b>{fmtTime(eligibility.nextAt)}</b>.</>}
                      </p>
                    )}
                  </div>
                  {history.length > 0 && (
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer text-xs font-bold text-slate-500">Last 48 hours ({history.length})</summary>
                      <ul className="mt-2 space-y-1.5 text-slate-600">
                        {history.map((h) => (
                          <li key={h.id} className="flex flex-wrap items-baseline gap-x-2">
                            <span className="initials text-base">{h.user.initials}</span>
                            <span>{fmtDateTime(h.recordedAt)} · {h.reason}</span>
                            {h.prnBefore != null && <Tag>{h.prnBefore}{h.prnAfter != null ? ` → ${h.prnAfter}` : ""}/10</Tag>}
                            {h.followUpResult && <Tag tone={h.followUpResult === "EFFECTIVE" ? "brand" : h.followUpResult === "PARTIAL" ? "amber" : "rose"}>{h.followUpResult === "EFFECTIVE" ? "Helped" : h.followUpResult === "PARTIAL" ? "Helped a little" : "Didn't help"}</Tag>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {later.length > 0 && (
        <DoseGroup title="Later today">
          {later.map((s) => (
            <DoseCard key={key(s)} s={s} user={user} canGive={canGive}>
              {s.state === "UPCOMING" && <div className="text-xs text-slate-500">Can be signed from {fmtTime(new Date(s.time.getTime() - PASS_WINDOW_MIN * 60000))}</div>}
            </DoseCard>
          ))}
        </DoseGroup>
      )}

      {injections.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">Long-acting injections</h2>
          {injections.map((o) => (
            <div key={o.id} className="card flex flex-wrap items-center gap-3 p-4">
              <Syringe size={20} className="text-violet-600" />
              <div className="flex-1"><DrugLine o={o} /><div className="text-sm text-slate-600">Every {o.injectionDays ?? 28} days · {o.instructions}</div></div>
              <Link href="/injections" className="btn-secondary btn-sm">Due dates</Link>
            </div>
          ))}
        </section>
      )}

      {done.length > 0 && (
        <DoseGroup title="Done" subtitle={`${done.length} signed today (and late last night)`}>
          {done.map((s) => <DoseCard key={key(s)} s={s} user={user} canGive={canGive} />)}
        </DoseGroup>
      )}
      {scheduled.length === 0 && prn.length === 0 && <div className="mt-8"><Empty>No medications on file for today.</Empty></div>}
    </PassProvider>
  );
}

/** Lowercase the first letter only, so "Bipolar I disorder" reads "bipolar I disorder". */
const lc = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

const key = (s: Sched) => `${s.order.id}-${s.time.toISOString()}`;

function DoseGroup({ title, subtitle, children, empty }: { title: string; subtitle?: string; children: React.ReactNode; empty?: string }) {
  const arr = Array.isArray(children) ? children : [children];
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        {subtitle && <span className="text-sm text-slate-500">{subtitle}</span>}
      </div>
      {arr.filter(Boolean).length === 0 && empty ? <Empty>{empty}</Empty> : <div className="space-y-3">{children}</div>}
    </section>
  );
}

function DrugLine({ o }: { o: Sched["order"] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[17px] font-extrabold text-slate-900">{o.drugName}</span>
      <span className="text-[15px] font-bold text-slate-600">{o.strength}</span>
      {o.psychotropic && <Tag tone="violet">Psych</Tag>}
      {o.controlled && <Tag tone="slate">C-{o.schedule}</Tag>}
      {o.highAlert && <Tag tone="amber">High alert</Tag>}
      {o.category === "TREATMENT" && <Tag tone="brand">Treatment</Tag>}
      {o.status === "ON_HOLD" && <StatusBadge status="ON_HOLD" />}
      {!o.verifiedAt && <Tag tone="clay">New, needs second check</Tag>}
    </div>
  );
}

function Instructions({ text }: { text: string }) {
  return <div className="mt-1.5 flex gap-1.5 text-sm font-semibold text-amber-800"><Eye size={15} className="mt-0.5 shrink-0" />{text}</div>;
}

function DoseCard({ s, children, canGive }: { s: Sched; user: { initials: string }; canGive: boolean; children?: React.ReactNode }) {
  const { order: o, time, state, admin } = s;
  const yesterday = time.toDateString() !== new Date().toDateString();
  const tint = state === "DUE" ? "ring-2 ring-amber-300" : state === "LATE" ? "ring-2 ring-rose-300" : "";
  // Traffic light: green given, amber due or refused (offer again), red late, held or missing.
  const bar = admin
    ? admin.status === "GIVEN" ? "bg-brand-600" : admin.status === "REFUSED" || admin.status === "AWAY" ? "bg-amber-500" : "bg-rose-600"
    : state === "LATE" ? "bg-rose-600" : state === "DUE" ? "bg-amber-500" : "";
  return (
    <div data-drug={o.drugName} className={`card relative overflow-hidden p-5 pl-6 ${tint} ${admin ? "bg-paper/60" : ""}`}>
      {bar && <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${bar}`} />}
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-[6.5rem] shrink-0">
          <div className="text-2xl font-semibold leading-none text-slate-800" style={{ fontFamily: "var(--font-display)" }}>{fmtTime(time).replace(" ", " ")}</div>
          {yesterday && <div className="mt-1 text-[11px] font-bold uppercase text-slate-500">yesterday</div>}
          <div className="mt-1.5"><StatusBadge status={state} /></div>
        </div>
        <div className="min-w-0 flex-1">
          <DrugLine o={o} />
          <div className="text-sm text-slate-600">
            {o.doseText}{o.form !== "tablet" && !o.doseText.includes(o.form) ? ` (${o.form})` : ""} · {o.route} · {o.frequencyText}{o.indication && <> · for {lc(o.indication)}</>}
          </div>
          {o.appearance && !admin && <div className="mt-1 text-sm text-slate-700">Looks like: {o.appearance}</div>}
          {o.instructions && !admin && <Instructions text={o.instructions} />}
          {(o.holdPulseBelow || o.holdSbpBelow || o.holdBgBelow) && !admin && (
            <div className="mt-1 text-xs font-semibold text-sky-800">
              Hold if {[o.holdPulseBelow && `pulse under ${o.holdPulseBelow}`, o.holdSbpBelow && `BP top number under ${o.holdSbpBelow}`, o.holdBgBelow && `blood sugar under ${o.holdBgBelow}`].filter(Boolean).join(" or ")}
            </div>
          )}
          {o.requiredVitals && !admin && state !== "UPCOMING" && <div className="mt-1 text-xs text-slate-500">Needs: {o.requiredVitals.split(",").map((v) => VITAL_LABELS[v]).join(", ")}</div>}
          {admin ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
              <span className="initials text-2xl">{admin.user.initials}</span>
              <span>{fmtTime(admin.recordedAt)}{admin.late && <b className="text-rose-600"> late</b>}</span>
              {admin.observed && <Tag tone="brand">Observed</Tag>}
              {admin.reason && <span>· {admin.reason}</span>}
              {admin.vitals && <span>· {vitalsSummary(admin.vitals)}</span>}
              {admin.note && <span>· “{admin.note}”</span>}
              {canGive && <span className="ml-auto"><VoidButton adminId={admin.id} /></span>}
            </div>
          ) : (
            children && <div className="mt-3">{children}</div>
          )}
        </div>
      </div>
    </div>
  );
}

