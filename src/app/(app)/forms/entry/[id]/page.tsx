import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { homesFor } from "@/lib/homes";
import { PageHeader, Banner, residentName } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { parseFields, showAnswer } from "@/lib/forms";
import { fmtDateTime } from "@/lib/schedule";
import { ArrowLeft } from "lucide-react";

/** A filed form, laid out like the paper version so it prints cleanly for a surveyor. */
export default async function FormEntry({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const s = await db.formSubmission.findUnique({ where: { id }, include: { template: true, resident: true, home: true, submittedBy: { select: { name: true, role: true } } } });
  if (!s || !(await homesFor(user)).some((h) => h.id === s.homeId)) notFound();
  const fields = parseFields(s.template.fields);
  const answers = JSON.parse(s.data) as Record<string, string | string[]>;
  return (
    <>
      <Link href={`/forms${s.residentId ? `?resident=${s.residentId}` : ""}`} className="no-print inline-flex items-center gap-1 text-sm font-bold text-brand-700 hover:underline"><ArrowLeft size={15} /> Forms</Link>
      {sp.saved && <div className="my-3"><Banner tone="brand">Filed. It&apos;s saved in the record.</Banner></div>}
      <PageHeader eyebrow={s.home.name} title={s.template.name} actions={<PrintButton />} />
      <div className="card max-w-3xl p-6" data-entry>
        <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1 border-b border-slate-200 pb-4 text-sm">
          {s.resident && <><dt className="text-slate-500">Resident</dt><dd className="font-medium">{residentName(s.resident)}, room {s.resident.room}</dd></>}
          <dt className="text-slate-500">Filed by</dt><dd className="font-medium">{s.submittedBy.name}</dd>
          <dt className="text-slate-500">Filed on</dt><dd className="font-medium">{fmtDateTime(s.submittedAt)}</dd>
        </dl>
        <ol className="space-y-3">
          {fields.map((f, i) => {
            const v = showAnswer(f, answers[f.id]);
            return (
              <li key={f.id} className="grid gap-1 border-b border-dashed border-slate-200 pb-2 sm:grid-cols-[1fr_1fr]">
                <span className="text-sm text-slate-700">{i + 1}. {f.label}</span>
                <span className={`text-[15px] ${v ? "font-medium" : "text-slate-400"} ${f.type === "signature" && v ? "initials text-xl" : ""}`}>{v || "No answer"}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}
