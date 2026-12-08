import Link from "next/link";
import { db } from "@/lib/db";
import { getPassBoard } from "@/lib/queries";
import { can } from "@/lib/roles";
import type { SessionUser } from "@/lib/auth";
import { Building2 } from "lucide-react";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);

/**
 * The leadership view: every house at a glance. Shown on the home screen for
 * administrators, nurses and BHPs, above their own catch-up.
 */
export async function FacilityDashboard({ user }: { user: SessionUser }) {
  const homes = await db.home.findMany({
    where: { active: true, ...(can(user.role, "allHomes") ? {} : { id: { in: user.homes.map((h) => h.homeId) } }) },
    orderBy: { name: "asc" },
  });
  if (homes.length === 0) return null;
  const weekAgo = new Date(new Date().getTime() - 7 * 86400000);
  const soon = new Date(new Date().getTime() + 30 * 86400000);

  const rows = await Promise.all(
    homes.map(async (h) => {
      const board = await getPassBoard(h.id);
      const where = { voidedAt: null, recordedAt: { gte: weekAgo }, resident: { homeId: h.id } };
      const [given, givenLate, refused, unchecked, incidents] = await Promise.all([
        db.administration.count({ where: { ...where, status: "GIVEN", scheduledFor: { not: null } } }),
        db.administration.count({ where: { ...where, status: "GIVEN", scheduledFor: { not: null }, late: true } }),
        db.administration.count({ where: { ...where, status: "REFUSED" } }),
        db.medOrder.count({ where: { verifiedAt: null, status: { not: "DISCONTINUED" }, resident: { homeId: h.id, status: { not: "DISCHARGED" } } } }),
        db.incident.count({ where: { status: "OPEN", resident: { homeId: h.id } } }),
      ]);
      const census = board.rows.filter((r) => r.resident.status !== "DISCHARGED").length;
      return { h, census, late: board.totals.late, due: board.totals.due, onTime: pct(given - givenLate, given), refused, unchecked, incidents, lowStock: board.totals.lowStock };
    }),
  );
  const training = await db.trainingRecord.count({ where: { expiresAt: { lte: soon }, user: { active: true, homes: { some: { homeId: { in: homes.map((h) => h.id) } } } } } });
  const sum = (k: "census" | "late" | "refused" | "unchecked" | "incidents") => rows.reduce((n, r) => n + r[k], 0);

  const tiles: { label: string; value: string | number; tone: "red" | "amber" | "green" | "plain"; href?: string }[] = [
    { label: "Residents in care", value: sum("census"), tone: "plain" },
    { label: "Doses late right now", value: sum("late"), tone: sum("late") ? "red" : "green", href: "/pass" },
    { label: "New meds waiting on a second check", value: sum("unchecked"), tone: sum("unchecked") ? "amber" : "green" },
    { label: "Refusals, last 7 days", value: sum("refused"), tone: sum("refused") > 5 ? "amber" : "plain", href: "/reports/psych" },
    { label: "Open incidents", value: sum("incidents"), tone: sum("incidents") ? "amber" : "green", href: "/incidents" },
    { label: "Trainings expiring in 30 days", value: training, tone: training ? "amber" : "green", href: "/admin/users" },
  ];
  const toneCls = { red: "bg-rose-50 text-rose-800 ring-rose-200", amber: "bg-amber-50 text-amber-900 ring-amber-200", green: "bg-brand-50 text-brand-800 ring-brand-200", plain: "bg-paper text-slate-800 ring-slate-200" };

  return (
    <section className="mb-6" data-facility-dashboard>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-medium"><Building2 size={18} /> All your houses</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => {
          const body = (
            <>
              <div className="text-3xl font-semibold tabular-nums">{t.value}</div>
              <div className="mt-1 text-xs font-medium leading-tight">{t.label}</div>
            </>
          );
          return t.href ? (
            <Link key={t.label} href={t.href} className={`rounded-m3-lg p-4 ring-1 hover:brightness-95 ${toneCls[t.tone]}`}>{body}</Link>
          ) : (
            <div key={t.label} className={`rounded-m3-lg p-4 ring-1 ${toneCls[t.tone]}`}>{body}</div>
          );
        })}
      </div>
      <div className="card mt-3 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs text-slate-600">
            <tr>
              <th className="px-4 py-2 font-medium">House</th>
              <th className="px-3 py-2 font-medium">Residents</th>
              <th className="px-3 py-2 font-medium">Late now</th>
              <th className="px-3 py-2 font-medium">Due now</th>
              <th className="px-3 py-2 font-medium">On time, 7 days</th>
              <th className="px-3 py-2 font-medium">Refusals, 7 days</th>
              <th className="px-3 py-2 font-medium">Needs second check</th>
              <th className="px-3 py-2 font-medium">Running low</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {rows.map((r) => (
              <tr key={r.h.id}>
                <td className="px-4 py-2.5 font-medium"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: r.h.color ?? "#3b6a55" }} />{r.h.name}</td>
                <td className="px-3 py-2.5 tabular-nums">{r.census}</td>
                <td className="px-3 py-2.5"><Light n={r.late} bad="red" /></td>
                <td className="px-3 py-2.5"><Light n={r.due} bad="amber" /></td>
                <td className={`px-3 py-2.5 font-semibold tabular-nums ${r.onTime == null ? "text-slate-400" : r.onTime >= 95 ? "text-brand-700" : r.onTime >= 85 ? "text-amber-800" : "text-rose-700"}`}>{r.onTime == null ? "None yet" : `${r.onTime}%`}</td>
                <td className="px-3 py-2.5 tabular-nums">{r.refused}</td>
                <td className="px-3 py-2.5"><Light n={r.unchecked} bad="amber" /></td>
                <td className="px-3 py-2.5"><Light n={r.lowStock} bad="amber" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Light({ n, bad }: { n: number; bad: "red" | "amber" }) {
  const cls = n === 0 ? "bg-brand-100 text-brand-800" : bad === "red" ? "bg-rose-600 text-white" : "bg-amber-100 text-amber-900";
  return <span className={`inline-flex min-w-8 justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${cls}`}>{n}</span>;
}
