import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/schedule";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  await requireUser("viewAudit");
  const { action, page } = await searchParams;
  const p = Math.max(1, Number(page) || 1);
  const where = action ? { action: { contains: action.toUpperCase() } } : {};
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 100, skip: (p - 1) * 100, include: { user: true } }),
    db.auditLog.count({ where }),
  ]);
  return (
    <>
      <PageHeader title="Audit trail" subtitle={`${total} events. Every sign-in, dose, order change and count is recorded here and can't be edited.`} />
      <form className="mb-4 flex gap-2">
        <input name="action" defaultValue={action} className="input w-64" placeholder="Filter by action, e.g. ORDER, ADMIN, LOGIN" />
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">When</th><th className="th">User</th><th className="th">Action</th><th className="th">Record</th><th className="th">Details</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="td whitespace-nowrap">{fmtDateTime(r.createdAt)}</td>
                <td className="td">{r.user?.username ?? "—"}</td>
                <td className="td font-mono text-xs">{r.action}</td>
                <td className="td text-xs">{r.entity}{r.entityId && <div className="font-mono text-slate-400">{r.entityId.slice(-8)}</div>}</td>
                <td className="td max-w-md"><code className="line-clamp-3 break-all text-[11px] text-slate-600">{r.details}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex gap-2">
        {p > 1 && <a className="btn-secondary btn-sm" href={`?action=${action ?? ""}&page=${p - 1}`}>← Newer</a>}
        {p * 100 < total && <a className="btn-secondary btn-sm" href={`?action=${action ?? ""}&page=${p + 1}`}>Older →</a>}
      </div>
    </>
  );
}
