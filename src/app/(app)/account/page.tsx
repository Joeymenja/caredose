import { requireUser, medTrainingStatus } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { PageHeader, Section, Banner, Tag } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { setPin, changePassword } from "./actions";
import { fmtDate } from "@/lib/schedule";
import { TRAINING_KINDS } from "@/lib/training";
import { TwoStep } from "./two-step";
import { mfaRequired } from "@/lib/roles";

export default async function Account({ searchParams }: { searchParams: Promise<{ setpin?: string }> }) {
  const user = await requireUser();
  const { setpin } = await searchParams;
  const t = await medTrainingStatus(user);
  const records = await db.trainingRecord.findMany({ where: { userId: user.id }, orderBy: { completedAt: "desc" } });
  const latest = [...new Map(records.map((r) => [r.kind, r])).values()];
  return (
    <>
      <PageHeader eyebrow="My account" title={user.name} subtitle={`${ROLE_LABELS[user.role as Role]} · signs as `} />
      <p className="-mt-5 mb-6"><span className="initials text-3xl">{user.initials}</span></p>
      {mfaRequired(user.role) && !user.totpEnabled && <div className="mb-6"><Banner tone="rose"><b>Turn on two-step sign-in.</b> Your role can change orders and settings, so it needs a code from your phone as well as your password.</Banner></div>}
      {(setpin || !user.pinHash) && <div className="mb-6"><Banner tone="clay"><b>Choose a PIN</b> so you can sign in on the home tablet with a tap and four digits.</Banner></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Quick sign-in PIN">
          <ActionForm action={setPin} submitLabel={user.pinHash ? "Change PIN" : "Save PIN"} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">New PIN (4-6 digits)</label><input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" className="input text-center text-xl tracking-[0.5em]" required autoComplete="off" /></div>
              <div><label className="label">Type it again</label><input name="pin2" type="password" inputMode="numeric" pattern="\d{4,6}" className="input text-center text-xl tracking-[0.5em]" required autoComplete="off" /></div>
            </div>
          </ActionForm>
        </Section>
        <Section title="Password">
          <ActionForm action={changePassword} submitLabel="Change password" className="space-y-3">
            <div><label className="label">Current password</label><input name="current" type="password" className="input" required autoComplete="current-password" /></div>
            <div><label className="label">New password (10+ characters)</label><input name="next" type="password" className="input" required autoComplete="new-password" /></div>
          </ActionForm>
        </Section>
        <Section title="Two-step sign-in" className="lg:col-span-2">
          <TwoStep user={user} required={mfaRequired(user.role)} />
        </Section>
        <Section title="My training" className="lg:col-span-2">
          {t.required && !t.ok && <div className="mb-3"><Banner tone="rose">Your medication assistance training is {t.record ? "expired" : "missing"}. You can&apos;t sign for meds until it&apos;s renewed.</Banner></div>}
          {latest.length === 0 ? <p className="text-sm text-slate-500">No training on file.</p> : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {latest.map((r) => {
                const expired = r.expiresAt && r.expiresAt < new Date();
                return (
                  <li key={r.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                    <span className="font-bold">{TRAINING_KINDS[r.kind]?.label ?? r.kind}</span>
                    <Tag tone={expired ? "rose" : "brand"}>{r.expiresAt ? `${expired ? "Expired" : "Good until"} ${fmtDate(r.expiresAt)}` : "No expiry"}</Tag>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
