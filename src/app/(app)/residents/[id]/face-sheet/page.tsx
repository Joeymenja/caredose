import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireResidentAccess } from "@/lib/homes";
import { db } from "@/lib/db";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";
import { careLevelLabel } from "@/lib/assessment";
import { fmtDate } from "@/lib/schedule";

/** Face sheet: the one-page summary that goes with a resident to the hospital or a new provider. */
export default async function FaceSheet({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  await requireResidentAccess(user, id);
  const r = await db.resident.findUnique({ where: { id } });
  if (!r) notFound();
  const activeMeds = await db.medOrder.count({ where: { residentId: id, status: "ACTIVE" } });
  const row = (label: string, value: React.ReactNode) => (
    <tr><th className="w-48 border border-slate-400 bg-slate-50 p-2 text-left align-top">{label}</th><td className="border border-slate-400 p-2">{value || "—"}</td></tr>
  );
  return (
    <div className="text-sm">
      <div className="no-print mb-4 flex items-center gap-2">
        <Link href={`/residents/${id}`} className="font-semibold text-brand-700">← Back to resident</Link>
        <span className="flex-1" />
        <Link href={`/residents/${id}/med-list`} className="btn-secondary btn-sm">Medication list</Link>
        <PrintButton />
      </div>
      <PrintHeader title="Resident Face Sheet" r={r} />
      <table className="w-full border-collapse">
        <tbody>
          {row("Full name", `${r.lastName}, ${r.firstName}${r.preferredName ? ` (goes by ${r.preferredName})` : ""}`)}
          {row("Date of birth / sex", `${r.dob.toLocaleDateString("en-US")} · ${r.sex === "F" ? "Female" : r.sex === "M" ? "Male" : r.sex || "—"}`)}
          {row("Room / unit", `${r.room}, ${r.wing}`)}
          {row("Admitted", fmtDate(r.admittedAt))}
          {row("Status", r.status === "AWAY" ? `Away: ${r.awayReason}` : r.status === "DISCHARGED" ? `Discharged ${r.dischargedAt ? fmtDate(r.dischargedAt) : ""}` : "In building")}
          {row("Code status", <b>{r.codeStatus}</b>)}
          {row("Allergies", <b className="text-rose-700">{r.allergies}</b>)}
          {row("Diagnoses", r.diagnoses)}
          {row("Care level", careLevelLabel(r.careLevel))}
          {row("Diet / swallowing", r.dietNotes)}
          {row("Primary physician", `${r.physician} ${r.physicianPhone}`)}
          {row("Pharmacy", r.pharmacy)}
          {row("Emergency contact / POA", r.emergencyContact)}
          {row("Active medications", `${activeMeds} (see attached medication list)`)}
        </tbody>
      </table>
    </div>
  );
}
