import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { keysHolder, controlledForHome } from "@/lib/keys";
import { PageHeader, residentName, Empty } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { WitnessFields } from "@/components/witness-fields";
import { submitShiftCount } from "../inventory/actions";
import { fmtDateTime } from "@/lib/schedule";
import { KeyRound, TriangleAlert, ArrowRightLeft } from "lucide-react";

/**
 * Med keys. No fixed shifts here, so the controlled-med count happens whenever the keys change
 * hands. Both people count together (blind: the expected balance is hidden), both sign,
 * and the person taking the keys becomes responsible for the med cart until the next count.
 */
export default async function KeysPage() {
  const user = await requireUser();
  const home = await getActiveHome(user);
  if (!home) return <Empty>Pick a house first.</Empty>;
  const holder = await keysHolder(home.id);
  const meds = await controlledForHome(home.id);
  const history = await db.shiftCount.findMany({ where: { homeId: home.id }, include: { incoming: true, outgoing: true }, orderBy: { createdAt: "desc" }, take: 10 });
  const mine = holder?.user.id === user.id;
  const hoursAgo = holder ? hoursSince(holder.at) : null;

  return (
    <>
      <PageHeader eyebrow={home.name} title="Med keys" subtitle="Count the controlled meds together every time the keys change hands. Whoever takes the keys is responsible for the cart until the next count." />

      <div className={`mb-6 flex flex-wrap items-center gap-4 rounded-m3-lg p-5 ${holder ? (holder.discrepancies ? "bg-rose-50" : "bg-brand-50") : "bg-clay-50"}`}>
        <span className={`grid size-14 place-items-center rounded-full ${holder?.discrepancies ? "bg-rose-100 text-rose-800" : "bg-brand-100 text-brand-800"}`}><KeyRound size={26} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-xl text-slate-900">{holder ? (mine ? "You have the keys" : `${holder.user.name} has the keys`) : "Nobody has counted in yet"}</div>
          <div className="text-sm text-slate-700">
            {holder
              ? <>Taken from {holder.from.name} at {fmtDateTime(holder.at)} ({hoursAgo! < 1 ? "less than an hour ago" : `${hoursAgo} hour${hoursAgo === 1 ? "" : "s"} ago`}). {holder.discrepancies ? <b className="text-rose-800">{holder.discrepancies} didn&apos;t match.</b> : "Everything matched."}</>
              : "Do the first count below to start the chain."}
          </div>
        </div>
      </div>

      {holder?.discrepancies ? (
        <div className="mb-6 flex gap-3 rounded-m3-md bg-rose-50 p-4 text-sm text-rose-900">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <div>The last count didn&apos;t match. Tell the manager on call now and write an incident report. <Link href="/incidents/new?type=MED_ERROR" className="font-medium underline">Report it</Link></div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="card p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg"><ArrowRightLeft size={18} /> Hand off the keys</h2>
          {meds.length === 0 ? (
            <p className="text-sm text-slate-600">No controlled meds in this house. You can still record the handoff so everyone knows who has the keys.</p>
          ) : (
            <p className="text-sm text-slate-600">Count each card or bottle together and type what you see. The number on file stays hidden so the count is honest.</p>
          )}
          <div className="mt-4">
            <ActionForm action={submitShiftCount} submitLabel="Both sign and save">
              <fieldset>
                <legend className="label">Which way are the keys going?</legend>
                <div className="flex flex-wrap gap-2">
                  <label className="chip has-[:checked]:chip-on cursor-pointer"><input type="radio" name="direction" value="taking" className="sr-only" defaultChecked={!mine} /> I&apos;m taking the keys</label>
                  <label className="chip has-[:checked]:chip-on cursor-pointer"><input type="radio" name="direction" value="handing" className="sr-only" defaultChecked={mine} /> I&apos;m handing them off</label>
                </div>
              </fieldset>
              {meds.length > 0 && (
                <ul className="divide-y divide-slate-200/70 rounded-m3-md bg-slate-50">
                  {meds.map((o) => (
                    <li key={o.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="font-medium text-slate-900">{o.drugName} {o.strength}</div>
                        <div className="text-slate-600">{residentName(o.resident)} · C-{o.schedule}{o.appearance ? ` · ${o.appearance}` : ""}</div>
                      </div>
                      <input name={`count_${o.id}`} type="number" min={0} step="0.5" inputMode="decimal" className="input w-28 text-center text-lg" required aria-label={`Count for ${o.drugName}, ${residentName(o.resident)}`} />
                    </li>
                  ))}
                </ul>
              )}
              <div>
                <label className="label" htmlFor="note">Note (required if anything doesn&apos;t match)</label>
                <textarea id="note" name="note" className="input" rows={2} />
              </div>
              <WitnessFields title="The other person" />
            </ActionForm>
          </div>
        </section>

        <aside>
          <h2 className="mb-3 text-base font-medium text-slate-800">Recent handoffs</h2>
          {history.length === 0 ? <div className="card-filled p-4 text-sm text-slate-600">None yet.</div> : (
            <ol className="card divide-y divide-slate-200/70 p-0 text-sm">
              {history.map((c) => (
                <li key={c.id} className="px-4 py-3">
                  <div className="text-slate-900">{c.outgoing.name} <span className="text-slate-500">→</span> {c.incoming.name}</div>
                  <div className="text-xs text-slate-600">{fmtDateTime(c.createdAt)} · {c.discrepancies ? <b className="text-rose-700">{c.discrepancies} off</b> : "matched"}</div>
                </li>
              ))}
            </ol>
          )}
          <Link href="/controlled" className="btn-text btn-sm mt-3">Controlled med records</Link>
        </aside>
      </div>
    </>
  );
}

function hoursSince(d: Date) {
  return Math.round((Date.now() - d.getTime()) / 3600000);
}
