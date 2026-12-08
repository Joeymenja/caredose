import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Tag, Empty, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { addNote } from "./actions";
import { fmtDateTime } from "@/lib/schedule";

export default async function Notes({ searchParams }: { searchParams: Promise<{ resident?: string }> }) {
  const user = await requireUser();
  const { resident } = await searchParams;
  const residents = await db.resident.findMany({ where: { status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } });
  const notes = await db.shiftNote.findMany({
    where: resident ? { residentId: resident } : {},
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { user: true, resident: true },
  });
  return (
    <>
      <PageHeader title="Shift notes" subtitle="Hand-off notes for the next shift. Notes can't be edited or deleted." />
      {can(user.role, "notes") && (
        <div className="card mb-6 p-4">
          <ActionForm action={addNote} submitLabel="Post note" className="space-y-3">
            <textarea name="body" rows={3} className="input" placeholder="What does the next shift need to know?" required />
            <div className="flex flex-wrap gap-3">
              <select name="residentId" className="input w-auto" defaultValue={resident ?? ""}>
                <option value="">General (no resident)</option>
                {residents.map((r) => <option key={r.id} value={r.id}>{residentName(r)}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="priority" value="HIGH" /> Important</label>
            </div>
          </ActionForm>
        </div>
      )}
      <form className="mb-4">
        <select name="resident" className="input w-auto" defaultValue={resident ?? ""}>
          <option value="">All notes</option>
          {residents.map((r) => <option key={r.id} value={r.id}>{residentName(r)}</option>)}
        </select>{" "}
        <button className="btn-secondary btn-sm">Filter</button>
      </form>
      {notes.length === 0 ? <Empty>No notes.</Empty> : (
        <ul className="space-y-3">
          {notes.map((n) => (
            <li key={n.id} className={`card p-4 ${n.priority === "HIGH" ? "border-l-4 border-l-rose-500" : ""}`}>
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {n.priority === "HIGH" && <Tag tone="rose">Important</Tag>}
                <span className="font-semibold text-slate-700">{n.user.name}</span> · {fmtDateTime(n.createdAt)}
                {n.resident && <Tag tone="brand">{residentName(n.resident)}</Tag>}
              </div>
              <p className="whitespace-pre-wrap text-sm">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
