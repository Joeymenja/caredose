import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Tag, residentName } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { reply } from "../actions";
import { fmtDateTime } from "@/lib/schedule";
import { ArrowLeft } from "lucide-react";

export default async function Thread({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const member = await db.threadMember.findUnique({ where: { threadId_userId: { threadId: id, userId: user.id } } });
  if (!member) notFound();
  const t = await db.messageThread.findUnique({
    where: { id },
    include: { resident: true, members: { include: { user: { select: { id: true, name: true } } } }, messages: { orderBy: { createdAt: "asc" }, include: { from: { select: { id: true, name: true, initials: true } } } } },
  });
  if (!t) notFound();
  // Opening the conversation marks it read.
  await db.threadMember.update({ where: { id: member.id }, data: { lastReadAt: new Date() } });

  return (
    <>
      <Link href="/messages" className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> Messages</Link>
      <PageHeader
        title={t.subject}
        subtitle={<>With {t.members.filter((m) => m.user.id !== user.id).map((m) => m.user.name).join(", ")}{t.resident && <> · about <Link className="underline" href={`/residents/${t.resident.id}`}>{residentName(t.resident)}</Link></>}</>}
      />
      <ol className="mb-5 space-y-3" data-messages>
        {t.messages.map((m) => {
          const mine = m.from.id === user.id;
          return (
            <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[38rem] rounded-m3-lg px-4 py-3 ${mine ? "bg-brand-100 text-brand-900" : "bg-slate-100 text-slate-900"}`}>
                <div className="mb-1 flex items-center gap-2 text-xs text-slate-600"><b>{mine ? "You" : m.from.name}</b> {fmtDateTime(m.createdAt)}</div>
                <div className="whitespace-pre-wrap text-[15px]">{m.body}</div>
              </div>
            </li>
          );
        })}
      </ol>
      {t.resident && <div className="mb-2"><Tag tone="sky">Part of {residentName(t.resident)}&apos;s record</Tag></div>}
      <div className="card p-4">
        <ActionForm action={reply} submitLabel="Send reply">
          <input type="hidden" name="threadId" value={t.id} />
          <label className="label" htmlFor="r-body">Reply</label>
          <textarea id="r-body" name="body" rows={3} className="input" required />
        </ActionForm>
      </div>
    </>
  );
}
