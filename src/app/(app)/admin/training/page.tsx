import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { ROLE_SHORT, type Role } from "@/lib/roles";
import { TRAINING_KINDS } from "@/lib/training";
import { PageHeader, Section } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { addTraining } from "./actions";
import { fmtDate } from "@/lib/schedule";

export default async function Training() {
  const user = await requireUser("manageTraining");
  const home = await getActiveHome(user);
  const staff = await db.user.findMany({
    where: { active: true, role: { not: "VIEWER" }, homes: { some: { homeId: home?.id ?? "" } } },
    include: { trainings: { orderBy: { completedAt: "desc" } } },
    orderBy: { name: "asc" },
  });
  const kinds = Object.entries(TRAINING_KINDS);
  const now = new Date();
  const soon = new Date(new Date().getTime() + 30 * 86400000);
  let gaps = 0;
  const cells = staff.map((s) => kinds.map(([k, meta]) => {
    const r = s.trainings.find((t) => t.kind === k);
    const state = !r ? (meta.required ? "missing" : "none") : r.expiresAt && r.expiresAt < now ? "expired" : r.expiresAt && r.expiresAt < soon ? "soon" : "ok";
    if (state === "missing" || state === "expired") gaps++;
    return { k, r, state };
  }));

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Staff training"
        subtitle={`Who's current on what at ${home?.name ?? "this home"}. Staff whose medication assistance training has lapsed are blocked from signing doses automatically.`}
        actions={<a href="/binder" className="btn-secondary">Open survey binder</a>}
      />
      <div className="card mb-6 overflow-x-auto p-1">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="th">Staff</th>
              {kinds.map(([k, m]) => <th key={k} className="th text-center" title={m.hint}>{m.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s, i) => (
              <tr key={s.id}>
                <td className="td whitespace-nowrap"><b>{s.name.split(",")[0]}</b><div className="text-xs text-slate-500">{ROLE_SHORT[s.role as Role]}</div></td>
                {cells[i].map(({ k, r, state }) => (
                  <td key={k} className="td text-center">
                    <span
                      className={`inline-block min-w-24 rounded-lg px-2 py-1 text-xs font-bold ${
                        state === "ok" ? "bg-brand-50 text-brand-800" : state === "soon" ? "bg-amber-100 text-amber-900" : state === "expired" ? "bg-rose-100 text-rose-800" : state === "missing" ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200" : "text-slate-400"
                      }`}
                    >
                      {state === "missing" ? "Missing" : state === "none" ? "—" : r?.expiresAt ? `${state === "expired" ? "Exp " : ""}${fmtDate(r.expiresAt)}` : "Done"}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="-mt-3 mb-6 text-sm text-slate-600">{gaps ? <><b className="text-rose-700">{gaps} gap{gaps > 1 ? "s" : ""}</b> to close before your next survey.</> : <b className="text-brand-700">Everyone is current.</b>}</p>
      <Section title="Log a completed training">
        <ActionForm action={addTraining} submitLabel="Save record" className="grid gap-3 sm:grid-cols-3">
          <div><label className="label">Staff member</label><select name="userId" className="input" required defaultValue="">{<option value="" disabled>Choose…</option>}{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
          <div><label className="label">Training</label><select name="kind" className="input">{kinds.map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></div>
          <div><label className="label">Completed on</label><input type="date" name="completedAt" className="input" required /></div>
          <div><label className="label">Expires (leave blank to use the usual period)</label><input type="date" name="expiresAt" className="input" /></div>
          <div className="sm:col-span-2"><label className="label">Note</label><input name="note" className="input" placeholder="e.g. Class provider, card number" /></div>
        </ActionForm>
      </Section>
    </>
  );
}
