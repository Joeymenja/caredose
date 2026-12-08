import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLES, ROLE_LABELS } from "@/lib/roles";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { createUser, updateUser } from "./actions";

export default async function Users() {
  await requireUser("manageUsers");
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return (
    <>
      <PageHeader title="Staff accounts" subtitle="Accounts are deactivated, never deleted, so their signatures stay on the record." />
      <div className="card mb-6 p-4">
        <h2 className="mb-3 font-bold">Add staff member</h2>
        <ActionForm action={createUser} submitLabel="Create account" className="grid gap-3 sm:grid-cols-3">
          <input name="name" className="input" placeholder="Full name" required />
          <input name="initials" className="input" placeholder="Initials" required maxLength={3} />
          <input name="username" className="input" placeholder="Username" required autoCapitalize="none" />
          <input name="password" type="password" className="input" placeholder="Temporary password (8+)" required autoComplete="new-password" />
          <select name="role" className="input" defaultValue="MEDTECH">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
        </ActionForm>
      </div>
      <div className="space-y-2">
        {users.map((u) => (
          <div key={u.id} className={`card p-4 ${u.active ? "" : "opacity-60"}`}>
            <ActionForm action={updateUser} submitLabel="Save" className="flex flex-wrap items-center gap-3 [&_button]:btn-sm">
              <input type="hidden" name="id" value={u.id} />
              <div className="min-w-48 flex-1">
                <div className="font-semibold">{u.name} <span className="text-slate-500">({u.initials})</span></div>
                <div className="text-xs text-slate-500">@{u.username}</div>
              </div>
              <select name="role" className="input w-auto" defaultValue={u.role}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="active" defaultChecked={u.active} /> Active</label>
              <input name="password" type="password" className="input w-44" placeholder="Reset password" autoComplete="new-password" />
            </ActionForm>
          </div>
        ))}
      </div>
    </>
  );
}
