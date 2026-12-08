import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/roles";
import { PageHeader, Tag, Empty, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { addNote } from "./actions";
import { fmtDateTime } from "@/lib/schedule";
import { getActiveHome } from "@/lib/homes";

export default async function Notes({ searchParams }: { searchParams: Promise<{ resident?: string }> }) {
  const user = await requireUser();
  const { resident } = await searchParams;
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const residents = await db.resident.findMany({ where: { status: { not: "DISCHARGED" }, homeId }, orderBy: { firstName: "asc" } });
  const notes = await db.shiftNote.findMany({
    where: resident ? { residentId: resident, resident: { homeId } } : { OR: [{ resident: { homeId } }, { residentId: null, user: { homes: { some: { homeId } } } }] },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { user: true, resident: true },
  });
  return (
    <>
      <PageHeader eyebrow={home?.name} title="Handoff notes" subtitle="What the next person on the floor needs to know. Notes are permanent: they can't be edited or deleted." />
      {can(user.role, "notes") && (
        <div className="card mb-6 p-4">
          <ActionForm action={addNote} submitLabel="Post note" className="space-y-3">
            <textarea name="body" rows={3} className="input" placeholder="What does the next person need to know?" required />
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
            <li key={n.id} className={`card p-4 ${n.priority === "HIGH" ? "border-l-4 border-l-clay-500" : ""}`}>
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {n.priority === "HIGH" && <Tag tone="clay">Important</Tag>}
                <span className="initials text-lg">{n.user.initials}</span><span className="font-semibold text-slate-700">{n.user.name}</span> · {fmtDateTime(n.createdAt)}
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
