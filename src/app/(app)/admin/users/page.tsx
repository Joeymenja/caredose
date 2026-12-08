import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLES, ROLE_LABELS, NEEDS_MED_TRAINING } from "@/lib/roles";
import { PageHeader, Tag, Section } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { createUser, updateUser, unlockUser } from "./actions";
import { fmtDateTime } from "@/lib/schedule";

export default async function Users() {
  await requireUser("manageUsers");
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }], include: { homes: true, trainings: { where: { kind: "MED_ASSIST" }, orderBy: { completedAt: "desc" }, take: 1 } } });
  const homes = await db.home.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const now = new Date();
  return (
    <>
      <PageHeader eyebrow="Admin" title="Staff" subtitle="Accounts are deactivated, never deleted, so their signatures stay on the record. Staff only see the homes they're assigned to." />
      <Section title="Add a staff member" className="mb-6">
        <ActionForm action={createUser} submitLabel="Create account" className="grid gap-3 sm:grid-cols-3">
          <input name="name" className="input" placeholder="Full name" required />
          <input name="initials" className="input" placeholder="Initials (shown on the MAR)" required maxLength={3} />
          <input name="username" className="input" placeholder="Username" required autoCapitalize="none" />
          <input name="password" type="password" className="input" placeholder="Temporary password (8+)" required autoComplete="new-password" />
          <select name="role" className="input" defaultValue="BHT">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
          <div className="flex flex-wrap items-center gap-3 text-sm">{homes.map((h) => <label key={h.id} className="flex items-center gap-1.5"><input type="checkbox" name="homes" value={h.id} defaultChecked={homes.length === 1} /> {h.name}</label>)}</div>
        </ActionForm>
      </Section>
      <div className="space-y-3">
        {users.map((u) => {
          const locked = u.lockedUntil && u.lockedUntil > now;
          const t = u.trainings[0];
          const trained = !NEEDS_MED_TRAINING.includes(u.role) || (t && (!t.expiresAt || t.expiresAt > now));
          return (
            <div key={u.id} className={`card p-5 ${u.active ? "" : "opacity-60"}`}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-800">{u.initials}</span>
                <div className="mr-auto">
                  <div className="font-extrabold">{u.name}</div>
                  <div className="text-xs text-slate-500">@{u.username} · last sign-in {u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "never"}</div>
                </div>
                {!u.active && <Tag>Deactivated</Tag>}
                {locked && <Tag tone="rose">Locked out</Tag>}
                <Tag tone={u.pinHash ? "brand" : "amber"}>{u.pinHash ? "PIN set" : "No PIN yet"}</Tag>
                {!trained && <Tag tone="rose">Med training lapsed</Tag>}
                {locked && <form action={unlockUser.bind(null, u.id, false)}><button className="btn-secondary btn-sm">Unlock</button></form>}
                {u.pinHash && <form action={unlockUser.bind(null, u.id, true)}><button className="btn-secondary btn-sm">Reset PIN</button></form>}
                <Link href={`/admin/users/${u.id}/documents`} className="btn-secondary btn-sm">Staff file</Link>
              </div>
              <ActionForm action={updateUser} submitLabel="Save" className="flex flex-wrap items-center gap-3 [&_button]:btn-sm">
                <input type="hidden" name="id" value={u.id} />
                <select name="role" className="input w-auto" defaultValue={u.role}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {homes.map((h) => <label key={h.id} className="flex items-center gap-1.5"><input type="checkbox" name="homes" value={h.id} defaultChecked={u.homes.some((x) => x.homeId === h.id)} /> {h.name}</label>)}
                </div>
                <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="active" defaultChecked={u.active} /> Active</label>
                <label className="flex items-center gap-1.5 text-sm" title="Can add, change, hold and stop med orders (a second staff member still checks each new one)"><input type="checkbox" name="canEnterOrders" defaultChecked={u.canEnterOrders} /> Med coordinator</label>
                <input name="password" type="password" className="input w-44" placeholder="Reset password" autoComplete="new-password" />
              </ActionForm>
            </div>
          );
        })}
      </div>
    </>
  );
}
