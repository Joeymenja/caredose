import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { getResidentPass } from "@/lib/queries";
import { Avatar, PageHeader, StatusBadge, Tag, residentName } from "@/components/ui";
import { RecordDose, FollowUpForm, VoidButton } from "@/components/record-dose";
import { age, fmtDateTime, fmtTime, PASS_WINDOW_MIN, vitalsSummary, VITAL_LABELS } from "@/lib/schedule";

export default async function ResidentPass({ params }: { params: Promise<{ residentId: string }> }) {
  const user = await requireUser();
  const { residentId } = await params;
  const data = await getResidentPass(residentId);
  if (!data) notFound();
  const { resident: r, scheduled, prn } = data;
  const canGive = can(user.role, "administer") && r.status !== "DISCHARGED";
  const away = r.status === "AWAY";

  return (
    <>
      <Link href="/pass" className="no-print text-sm font-semibold text-brand-700">← All residents</Link>

      {/* Identity banner: confirm the right person before every pass */}
      <div className="card mt-3 flex flex-wrap items-center gap-4 p-4">
        <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{residentName(r)}</h1>
          <div className="text-sm text-slate-600">
            Room {r.room} · {r.wing} · {age(r.dob)} yrs · DOB {r.dob.toLocaleDateString("en-US")}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className={`rounded-md px-2 py-1 text-xs font-bold ${r.allergies === "NKDA" ? "bg-slate-100 text-slate-700" : "bg-rose-600 text-white"}`}>
              Allergies: {r.allergies}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-1 text-xs font-bold text-white">{r.codeStatus}</span>
            {away && <span className="rounded-md bg-violet-600 px-2 py-1 text-xs font-bold text-white">Away: {r.awayReason ?? "out of building"}</span>}
          </div>
        </div>
        <Link href={`/residents/${r.id}`} className="btn-secondary no-print">Profile & orders</Link>
      </div>

      {away && (
        <p className="mt-4 rounded-lg bg-violet-50 p-3 text-sm text-violet-800">
          This resident is marked away. Document missed doses as &quot;Resident away&quot;, or return them to the building from their profile.
        </p>
      )}

      <section className="mt-6">
        <PageHeader title="Scheduled today" subtitle={`${scheduled.length} doses (includes the last few hours of yesterday)`} />
        <div className="space-y-3">
          {scheduled.length === 0 && <p className="text-sm text-slate-500">No scheduled meds today.</p>}
          {scheduled.map(({ order: o, time, state, admin }) => (
            <div
              key={`${o.id}-${time.toISOString()}`}
              data-drug={o.drugName}
              className={`card p-4 ${state === "DUE" ? "border-amber-300 bg-amber-50/40" : state === "LATE" ? "border-rose-300 bg-rose-50/40" : ""}`}
            >
              <div className="flex flex-wrap items-start gap-3">
                <div className="w-20 shrink-0 text-lg font-bold text-slate-700">
                  {fmtTime(time)}
                  {time.toDateString() !== new Date().toDateString() && <div className="text-xs font-semibold text-slate-500">yesterday</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{o.drugName} {o.strength}</span>
                    {o.controlled && <Tag tone="violet">C-{o.schedule}</Tag>}
                    {o.category === "TREATMENT" && <Tag tone="brand">Treatment</Tag>}
                    <StatusBadge status={state} />
                  </div>
                  <div className="text-sm text-slate-600">
                    {o.doseText} {o.form !== "tablet" ? `(${o.form})` : ""} · {o.route} · {o.frequencyText}
                    {o.indication && <> · for {o.indication.toLowerCase()}</>}
                  </div>
                  {o.instructions && <div className="mt-1 text-sm font-medium text-amber-800">⚠ {o.instructions}</div>}
                  {(o.holdPulseBelow || o.holdSbpBelow || o.holdBgBelow) && (
                    <div className="mt-1 text-xs text-sky-800">
                      Hold if: {[o.holdPulseBelow && `pulse < ${o.holdPulseBelow}`, o.holdSbpBelow && `SBP < ${o.holdSbpBelow}`, o.holdBgBelow && `BG < ${o.holdBgBelow}`].filter(Boolean).join(", ")}
                    </div>
                  )}
                  {o.requiredVitals && !admin && (
                    <div className="mt-1 text-xs text-slate-500">Requires: {o.requiredVitals.split(",").map((v) => VITAL_LABELS[v]).join(", ")}</div>
                  )}
                  {admin ? (
                    <div className="mt-2 text-sm text-slate-600">
                      {admin.user.initials} at {fmtTime(admin.recordedAt)}
                      {admin.late && <span className="font-semibold text-rose-600"> (late)</span>}
                      {admin.reason && <> · {admin.reason}</>}
                      {admin.vitals && <> · {vitalsSummary(admin.vitals)}</>}
                      {admin.note && <> · “{admin.note}”</>}
                      {canGive && <div className="mt-1"><VoidButton adminId={admin.id} /></div>}
                    </div>
                  ) : state === "UPCOMING" ? (
                    <div className="mt-2 text-xs text-slate-500">Can be documented from {fmtTime(new Date(time.getTime() - PASS_WINDOW_MIN * 60000))}</div>
                  ) : state !== "ON_HOLD" && (
                    <div className="mt-3">
                      <RecordDose
                        orderId={o.id}
                        scheduledFor={time.toISOString()}
                        isPrn={false}
                        requiredVitals={o.requiredVitals}
                        canGive={canGive}
                        late={state === "LATE"}
                        disabled={away}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <PageHeader title="As needed (PRN)" />
        <div className="space-y-3">
          {prn.length === 0 && <p className="text-sm text-slate-500">No PRN orders.</p>}
          {prn.map(({ order: o, history, eligibility }) => {
            const pendingFu = history.filter((h) => h.status === "GIVEN" && h.followUpDueAt && !h.followUpAt);
            return (
              <div key={o.id} data-drug={o.drugName} className="card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{o.drugName} {o.strength}</span>
                  {o.controlled && <Tag tone="violet">C-{o.schedule}</Tag>}
                  {o.status === "ON_HOLD" && <StatusBadge status="ON_HOLD" />}
                </div>
                <div className="text-sm text-slate-600">
                  {o.doseText} · {o.route} · {o.frequencyText}
                  {o.prnMaxPerDay && <> · max {o.prnMaxPerDay}/24h</>} · for {o.indication.toLowerCase()}
                </div>
                {o.instructions && <div className="mt-1 text-sm font-medium text-amber-800">⚠ {o.instructions}</div>}

                {pendingFu.map((h) => (
                  <div key={h.id} className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
                    <div className="text-sm font-semibold text-amber-900">
                      Follow-up {h.followUpDueAt! <= new Date() ? "due now" : `due at ${fmtTime(h.followUpDueAt!)}`} for the dose given at {fmtTime(h.recordedAt)} ({h.reason})
                    </div>
                    {canGive && <FollowUpForm adminId={h.id} />}
                  </div>
                ))}

                <div className="mt-3">
                  {eligibility.ok ? (
                    <RecordDose orderId={o.id} isPrn requiredVitals={o.requiredVitals} canGive={canGive} disabled={away} />
                  ) : (
                    <p className="text-sm text-slate-600">
                      <span className="font-semibold text-slate-800">Not available yet.</span> {eligibility.reason}
                      {"nextAt" in eligibility && eligibility.nextAt && <> · next eligible {fmtTime(eligibility.nextAt)}</>}
                    </p>
                  )}
                </div>

                {history.length > 0 && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-500">Last 48 hours ({history.length})</summary>
                    <ul className="mt-2 space-y-1 text-slate-600">
                      {history.map((h) => (
                        <li key={h.id}>
                          {fmtDateTime(h.recordedAt)} · {h.user.initials} · {h.reason}
                          {h.vitals && <> · {vitalsSummary(h.vitals)}</>}
                          {h.followUpResult && <> · follow-up: {h.followUpResult.replace("_", " ").toLowerCase()} {h.followUpNote && `(${h.followUpNote})`}</>}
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
    </>
  );
}
