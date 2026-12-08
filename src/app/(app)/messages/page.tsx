import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome } from "@/lib/homes";
import { messageableIds } from "@/lib/messages";
import { PageHeader, Empty, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { startThread } from "./actions";
import { fmtDateTime } from "@/lib/schedule";
import { PenSquare } from "lucide-react";

/** Secure messages between staff. Nothing leaves CareDose, and every message is kept. */
export default async function Messages({ searchParams }: { searchParams: Promise<{ new?: string; resident?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const home = await getActiveHome(user);
  const threads = await db.threadMember.findMany({
    where: { userId: user.id },
    include: { thread: { include: { resident: true, members: { include: { user: { select: { name: true, id: true } } } }, messages: { orderBy: { createdAt: "desc" }, take: 1, include: { from: { select: { name: true } } } } } } },
    orderBy: { thread: { lastAt: "desc" } },
    take: 100,
  });
  const ids = await messageableIds(user);
  const staff = await db.user.findMany({ where: { id: { in: [...ids] } }, select: { id: true, name: true, role: true, homes: { select: { homeId: true } } }, orderBy: { name: "asc" } });
  const sameHouse = staff.filter((s) => s.homes.some((h) => h.homeId === home?.id));
  const others = staff.filter((s) => !sameHouse.includes(s));
  const residents = await db.resident.findMany({ where: { homeId: home?.id ?? "__none__", status: { not: "DISCHARGED" } }, orderBy: { lastName: "asc" } });
  const composing = sp.new !== undefined || sp.resident !== undefined;

  return (
    <>
      <PageHeader title="Messages" subtitle="Private messages between staff. Kept in the record like everything else." actions={!composing && <Link href="/messages?new" className="btn-primary"><PenSquare size={16} /> New message</Link>} />
      {composing && (
        <div className="card mb-6 p-5">
          <h2 className="mb-3 text-lg font-medium">New message</h2>
          <ActionForm action={startThread} submitLabel="Send">
            <div>
              <span className="label">To</span>
              <div className="flex flex-wrap gap-2">
                {[...sameHouse, ...others].map((s) => (
                  <label key={s.id} className="chip cursor-pointer has-[:checked]:chip-on"><input type="checkbox" name="to" value={s.id} className="sr-only" /> {s.name}{!sameHouse.includes(s) && <span className="text-xs text-slate-500"> (other house)</span>}</label>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="m-res">About a resident (optional)</label>
                <select id="m-res" name="residentId" className="input" defaultValue={sp.resident ?? ""}>
                  <option value="">Nobody in particular</option>
                  {residents.map((r) => <option key={r.id} value={r.id}>{residentName(r)}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="m-subj">Subject</label>
                <input id="m-subj" name="subject" className="input" placeholder="e.g. Pharmacy delivery tomorrow" />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="m-body">Message</label>
              <textarea id="m-body" name="body" rows={4} className="input" required />
            </div>
          </ActionForm>
        </div>
      )}
      {threads.length === 0 ? <Empty>No messages yet.</Empty> : (
        <ul className="card divide-y divide-slate-200/70 p-0">
          {threads.map(({ thread: t, lastReadAt }) => {
            const last = t.messages[0];
            const unread = last && last.fromId !== user.id && (!lastReadAt || lastReadAt < t.lastAt);
            const who = t.members.filter((m) => m.user.id !== user.id).map((m) => m.user.name.split(" ")[0]).join(", ");
            return (
              <li key={t.id}>
                <Link href={`/messages/${t.id}`} data-thread className={`flex items-start gap-3 px-4 py-3 hover:bg-slate-100/70 ${unread ? "bg-brand-50/60" : ""}`}>
                  <span className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${unread ? "bg-brand-600" : "bg-transparent"}`} aria-label={unread ? "Unread" : undefined} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`truncate ${unread ? "font-semibold" : "font-medium"}`}>{t.subject}</span>
                      {t.resident && <Tag tone="sky">{residentName(t.resident)}</Tag>}
                    </div>
                    <div className="truncate text-sm text-slate-600">With {who}{last ? ` · ${last.from.name.split(" ")[0]}: ${last.body}` : ""}</div>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">{fmtDateTime(t.lastAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
