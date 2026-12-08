import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getActiveHome, requireResidentAccess } from "@/lib/homes";
import { can } from "@/lib/roles";
import { PageHeader, Empty, Tag, Banner, residentName } from "@/components/ui";
import { ConfirmAction } from "@/components/confirm-action";
import { retireTemplate } from "./actions";
import { fmtDateTime } from "@/lib/schedule";
import { Plus, ClipboardList } from "lucide-react";

/** The house's own forms: fill one out, or see what's been filed. */
export default async function Forms({ searchParams }: { searchParams: Promise<{ resident?: string; created?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const home = await getActiveHome(user);
  const resident = sp.resident ? (await requireResidentAccess(user, sp.resident), await db.resident.findUnique({ where: { id: sp.resident } })) : null;
  const [templates, recent] = await Promise.all([
    db.formTemplate.findMany({ where: { active: true, ...(resident ? { appliesTo: "RESIDENT" } : {}) }, orderBy: { name: "asc" }, include: { _count: { select: { submissions: true } } } }),
    db.formSubmission.findMany({ where: { homeId: home?.id ?? "__none__", ...(resident ? { residentId: resident.id } : {}) }, include: { template: true, resident: true, submittedBy: { select: { name: true } } }, orderBy: { submittedAt: "desc" }, take: 30 }),
  ]);
  const manage = can(user.role, "manageTraining");
  const q = resident ? `?resident=${resident.id}` : "";

  return (
    <>
      <PageHeader
        eyebrow={resident ? residentName(resident) : home?.name}
        title="Forms"
        subtitle="Your house's own checklists and state forms, filled out on the tablet and kept in the record."
        actions={manage && <Link href="/forms/new" className="btn-primary"><Plus size={16} /> Build a form</Link>}
      />
      {sp.created && <div className="mb-4"><Banner tone="brand">Form saved. Staff can fill it out now.</Banner></div>}
      <h2 className="mb-2 text-lg font-medium">Fill one out</h2>
      {templates.length === 0 ? <Empty>No forms yet.{manage ? " Build one from your paper form." : ""}</Empty> : (
        <ul className="mb-6 grid gap-3 md:grid-cols-2" data-templates>
          {templates.map((t) => (
            <li key={t.id} className="card flex items-start gap-3 p-4">
              <ClipboardList size={22} className="mt-0.5 shrink-0 text-brand-700" />
              <div className="min-w-0 flex-1">
                <Link href={`/forms/${t.id}${q}`} className="font-medium hover:underline">{t.name}</Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                  <Tag>{t.appliesTo === "HOUSE" ? "Whole house" : "Per resident"}</Tag>
                  <span>{t._count.submissions} filed</span>
                  {t.description && <span>· {t.description}</span>}
                </div>
              </div>
              <Link href={`/forms/${t.id}${q}`} className="btn-tonal btn-sm">Fill out</Link>
              {manage && <ConfirmAction run={retireTemplate.bind(null, t.id)} label="Retire" question="Stop using it? Filed copies stay." />}
            </li>
          ))}
        </ul>
      )}
      <h2 className="mb-2 mt-6 text-lg font-medium">Recently filed</h2>
      {recent.length === 0 ? <Empty>Nothing filed yet.</Empty> : (
        <ul className="card divide-y divide-slate-200/70 p-0">
          {recent.map((s) => (
            <li key={s.id}>
              <Link href={`/forms/entry/${s.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-slate-100/70">
                <span className="font-medium">{s.template.name}</span>
                {s.resident && <Tag tone="sky">{residentName(s.resident)}</Tag>}
                <span className="ml-auto text-slate-600">{s.submittedBy.name} · {fmtDateTime(s.submittedAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
