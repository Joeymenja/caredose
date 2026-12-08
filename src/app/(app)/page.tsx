import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPassBoard, pendingAcks } from "@/lib/queries";
import { getActiveHome, HOME_TYPES } from "@/lib/homes";
import { PageHeader, Stat, Avatar, Empty, Tag, residentName, Section, Banner } from "@/components/ui";
import { fmtDateTime, fmtTime, fmtDate } from "@/lib/schedule";
import { can } from "@/lib/roles";
import { ArrowRight, BellRing, Syringe, Luggage, Pill, Clock3, ShieldCheck, GraduationCap } from "lucide-react";

function ago(d: Date) {
  const m = Math.round((new Date().getTime() - d.getTime()) / 60000);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 36 ? `${h} hr ago` : `${Math.round(h / 24)} days ago`;
}

export default async function Today({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const home = await getActiveHome(user);
  const homeId = home?.id ?? "__none__";
  const board = await getPassBoard(homeId);
  const acks = await pendingAcks(user.id, homeId);
  const notes = await db.shiftNote.findMany({
    where: { OR: [{ resident: { homeId } }, { residentId: null, user: { homes: { some: { homeId } } } }] },
    take: 5, orderBy: { createdAt: "desc" }, include: { user: true, resident: true },
  });
  const lastCount = await db.shiftCount.findFirst({
    where: { lines: { some: { order: { resident: { homeId } } } } },
    orderBy: { createdAt: "desc" }, include: { outgoing: true, incoming: true },
  });
  const passes = await db.leavePass.findMany({ where: { returnedAt: null, resident: { homeId } }, include: { resident: true }, orderBy: { expectedReturn: "asc" } });
  const soon = new Date(new Date().getTime() + 30 * 86400000);
  const expiring = can(user.role, "manageTraining")
    ? await db.trainingRecord.findMany({ where: { expiresAt: { lte: soon }, user: { active: true, homes: { some: { homeId } } } }, include: { user: true }, orderBy: { expiresAt: "asc" } })
    : [];
  // Only the newest record per person+kind matters.
  const latest = new Map<string, (typeof expiring)[number]>();
  for (const t of expiring) {
    const newer = await db.trainingRecord.findFirst({ where: { userId: t.userId, kind: t.kind, completedAt: { gt: t.completedAt } } });
    if (!newer) latest.set(`${t.userId}:${t.kind}`, t);
  }
  const trainingAlerts = [...latest.values()];

  const attention = board.rows.filter((r) => r.late > 0 || r.due > 0);
  const injSoon = board.injections.filter((i) => i.daysLeft <= 3);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const census = board.rows.length;
  const nothing = attention.length + board.followUps.length + acks.length + injSoon.length === 0;

  return (
    <>
      {denied && <div className="mb-4"><Banner tone="amber">Your role doesn&apos;t have access to that page.</Banner></div>}
      <PageHeader
        eyebrow={home ? `${home.name} · ${HOME_TYPES[home.type]?.short} · ${census} residents in house` : undefined}
        title={`${greeting}, ${user.name.split(" ")[0]}.`}
        subtitle={nothing ? "Everything's caught up. Take a breath." : "Here's what needs you right now. Most urgent first."}
        actions={<Link href="/pass" className="btn-primary"><Pill size={16} /> Start med pass</Link>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label="Due now" value={board.totals.due} tone={board.totals.due ? "amber" : "slate"} href="/pass" />
        <Stat label="Late" value={board.totals.late} tone={board.totals.late ? "rose" : "slate"} href="/pass" />
        <Stat label="Documented" value={`${board.totals.given}/${board.totals.scheduled}`} tone="brand" hint="today so far" />
        <Stat label="PRN checks" value={board.totals.followUps} tone={board.totals.followUps ? "clay" : "slate"} href="/pass" hint="effectiveness due" />
        <Stat label="Injections" value={board.totals.injectionsDue} tone={board.totals.injectionsDue ? "clay" : "slate"} href="/injections" hint="due in 3 days" />
        <Stat label="Low stock" value={board.totals.lowStock} tone={board.totals.lowStock ? "rose" : "slate"} href="/inventory" hint="reorder" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Section title="Needs you" className="lg:col-span-2">
          {nothing ? (
            <Empty icon="☀️">Nothing due right now. The next dose is {board.rows.flatMap((r) => r.next ? [r.next.time] : []).sort((a, b) => a.getTime() - b.getTime())[0] ? `at ${fmtTime(board.rows.flatMap((r) => r.next ? [r.next.time] : []).sort((a, b) => a.getTime() - b.getTime())[0])}` : "tomorrow"}.</Empty>
          ) : (
            <ul className="-mx-2 divide-y divide-slate-100">
              {acks.length > 0 && (
                <li>
                  <Link href="/pass/changes" className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-clay-100 text-clay-700"><BellRing size={17} /></span>
                    <div className="flex-1 text-sm">
                      <div className="font-bold">{acks.length} medication change{acks.length > 1 ? "s" : ""} to review</div>
                      <div className="text-slate-500">{acks.slice(0, 2).map((a) => `${a.resident.firstName}: ${a.drugName.split(" (")[0]}`).join(" · ")}{acks.length > 2 ? " …" : ""}</div>
                    </div>
                    <Tag tone="clay">Review</Tag>
                    <ArrowRight size={16} className="text-slate-400" />
                  </Link>
                </li>
              )}
              {attention.filter((r) => r.late).map((r) => <ResidentRow key={r.resident.id} r={r} />)}
              {board.followUps.map((f) => (
                <li key={f.id}>
                  <Link href={`/pass/${f.residentId}`} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50">
                    <Avatar photo={f.resident.photo} first={f.resident.firstName} last={f.resident.lastName} color={f.resident.avatarColor} size={36} />
                    <div className="flex-1 text-sm">
                      <div className="font-bold">{residentName(f.resident)}</div>
                      <div className="text-slate-500">How did the {f.order.drugName.split(" (")[0]} work? Check was due {fmtTime(f.followUpDueAt!)}</div>
                    </div>
                    <Tag tone="clay">PRN check</Tag>
                    <ArrowRight size={16} className="text-slate-400" />
                  </Link>
                </li>
              ))}
              {attention.filter((r) => !r.late).map((r) => <ResidentRow key={r.resident.id} r={r} />)}
              {injSoon.map((i) => (
                <li key={i.order.id}>
                  <Link href="/injections" className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Syringe size={17} /></span>
                    <div className="flex-1 text-sm">
                      <div className="font-bold">{residentName(i.resident)}: {i.order.drugName.split(" (")[0]}</div>
                      <div className="text-slate-500">Injection {i.daysLeft < 0 ? `overdue by ${-i.daysLeft} day${i.daysLeft === -1 ? "" : "s"}` : i.daysLeft === 0 ? "due today" : `due ${fmtDate(i.due)}`}</div>
                    </div>
                    <Tag tone={i.daysLeft < 0 ? "rose" : "violet"}>{i.daysLeft < 0 ? "Overdue" : i.daysLeft === 0 ? "Today" : `${i.daysLeft}d`}</Tag>
                    <ArrowRight size={16} className="text-slate-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <div className="space-y-6">
          <Section title="Handoff notes" action={<Link href="/notes" className="text-xs font-bold text-brand-700 hover:underline">All notes</Link>}>
            {notes.length === 0 ? <Empty>No notes yet.</Empty> : (
              <ul className="space-y-3.5">
                {notes.map((n) => (
                  <li key={n.id} className={`border-l-2 pl-3 text-sm ${n.priority === "HIGH" ? "border-clay-500" : "border-slate-200"}`}>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="initials text-base">{n.user.initials}</span> {ago(n.createdAt)}
                      {n.priority === "HIGH" && <Tag tone="clay">Important</Tag>}
                    </div>
                    {n.resident && <div className="font-bold text-slate-800">{residentName(n.resident)}</div>}
                    <p className="line-clamp-3 text-slate-700">{n.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {passes.length > 0 && (
            <Section title={<span className="flex items-center gap-2"><Luggage size={18} className="text-slate-400" /> Out on pass</span>}>
              <ul className="space-y-2 text-sm">
                {passes.map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <Avatar first={p.resident.firstName} last={p.resident.lastName} color={p.resident.avatarColor} photo={p.resident.photo} size={30} />
                    <div className="flex-1">
                      <div className="font-bold">{p.resident.firstName} {p.resident.lastName}</div>
                      <div className="text-xs text-slate-500">Back {fmtDateTime(p.expectedReturn)}</div>
                    </div>
                    <Link href={`/passes/${p.id}`} className="btn-secondary btn-sm">Return</Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title={<span className="flex items-center gap-2"><ShieldCheck size={18} className="text-slate-400" /> Controlled count</span>}>
            {lastCount ? (
              <p className="text-sm text-slate-700">
                Last counted <b>{ago(lastCount.createdAt)}</b> by <span className="initials text-base">{lastCount.outgoing.initials}</span> and <span className="initials text-base">{lastCount.incoming.initials}</span>.{" "}
                {lastCount.discrepancies ? <span className="font-bold text-rose-600">{lastCount.discrepancies} didn&apos;t match.</span> : <span className="font-semibold text-brand-700">Everything matched.</span>}
              </p>
            ) : (
              <p className="text-sm text-slate-500">No count recorded yet. Count whenever the med keys change hands.</p>
            )}
            <Link href="/controlled/count" className="btn-secondary btn-sm mt-3"><Clock3 size={13} /> Count now</Link>
          </Section>

          {trainingAlerts.length > 0 && (
            <Section title={<span className="flex items-center gap-2"><GraduationCap size={18} className="text-slate-400" /> Training due</span>} action={<Link href="/admin/training" className="text-xs font-bold text-brand-700 hover:underline">Manage</Link>}>
              <ul className="space-y-1.5 text-sm">
                {trainingAlerts.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <span><b>{t.user.name.split(",")[0]}</b> · {TRAINING_SHORT[t.kind] ?? t.kind}</span>
                    <Tag tone={t.expiresAt! < new Date() ? "rose" : "amber"}>{t.expiresAt! < new Date() ? "Expired" : `Due ${fmtDate(t.expiresAt!)}`}</Tag>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

const TRAINING_SHORT: Record<string, string> = { MED_ASSIST: "Med assistance", CPR: "CPR", FIRST_AID: "First aid", TB: "TB test", FINGERPRINT: "Fingerprint card", CPI: "De-escalation", ORIENTATION: "Orientation" };

function ResidentRow({ r }: { r: Awaited<ReturnType<typeof getPassBoard>>["rows"][number] }) {
  return (
    <li>
      <Link href={`/pass/${r.resident.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-slate-50">
        <Avatar photo={r.resident.photo} first={r.resident.firstName} last={r.resident.lastName} color={r.resident.avatarColor} size={36} />
        <div className="flex-1 text-sm">
          <div className="font-bold">{residentName(r.resident)}</div>
          <div className="text-slate-500">Room {r.resident.room} · {r.slots.filter((s) => s.state === "LATE" || s.state === "DUE").length} dose{r.late + r.due > 1 ? "s" : ""} waiting</div>
        </div>
        {r.late > 0 && <Tag tone="rose">{r.late} late</Tag>}
        {r.due > 0 && <Tag tone="amber">{r.due} due</Tag>}
        <ArrowRight size={16} className="text-slate-400" />
      </Link>
    </li>
  );
}
