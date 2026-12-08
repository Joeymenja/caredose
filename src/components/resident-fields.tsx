import type { Resident } from "@prisma/client";

export function ResidentFields({ r, homes, activeHomeId }: { r?: Resident; homes?: { id: string; name: string }[]; activeHomeId?: string }) {
  const v = (k: keyof Resident) => (r?.[k] as string | undefined) ?? undefined;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {r && <input type="hidden" name="id" value={r.id} />}
      <F label="First name" name="firstName" d={v("firstName")} required />
      <F label="Last name" name="lastName" d={v("lastName")} required />
      <F label="Preferred name" name="preferredName" d={v("preferredName")} />
      <F label="Date of birth" name="dob" type="date" d={r ? r.dob.toISOString().slice(0, 10) : undefined} required />
      <div>
        <label className="label">Sex</label>
        <select name="sex" className="input" defaultValue={r?.sex ?? ""}>
          <option value="">—</option><option value="F">Female</option><option value="M">Male</option><option value="X">Other</option>
        </select>
      </div>
      <div>
        <label className="label">Code status</label>
        <select name="codeStatus" className="input" defaultValue={r?.codeStatus ?? "Full code"}>
          <option>Full code</option><option>DNR</option><option>DNR / DNI</option><option>POLST on file</option>
        </select>
      </div>
      {homes && homes.length > 1 ? (
        <div>
          <label className="label">Home</label>
          <select name="homeId" className="input" defaultValue={r?.homeId ?? activeHomeId}>{homes.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
        </div>
      ) : <input type="hidden" name="homeId" value={r?.homeId ?? activeHomeId ?? ""} />}
      <F label="Room / bed" name="room" d={v("room")} required />
      <F label="Hall / unit" name="wing" d={v("wing") ?? "Main"} required />
      <div>
        <label className="label">Legal status</label>
        <select name="legalStatus" className="input" defaultValue={r?.legalStatus ?? "Voluntary"}>
          <option>Voluntary</option><option>Court-ordered treatment</option><option>Guardian</option><option>Probation / parole condition</option>
        </select>
      </div>
      <F label="Guardian / fiduciary (if any)" name="guardian" d={v("guardian")} />
      <div>
        <label className="label">Medications</label>
        <select name="selfAdminLevel" className="input" defaultValue={r?.selfAdminLevel ?? "ASSIST"}>
          <option value="ASSIST">Staff assist with self-administration</option>
          <option value="INDEPENDENT">Self-administers (staff monitor)</option>
        </select>
      </div>
      <F label="Psychiatric prescriber" name="psychiatrist" d={v("psychiatrist")} />
      <F label="Allergies (NKDA if none)" name="allergies" d={v("allergies") ?? "NKDA"} required wide />
      <F label="Diagnoses" name="diagnoses" d={v("diagnoses")} wide />
      <F label="Primary physician" name="physician" d={v("physician")} />
      <F label="Physician phone" name="physicianPhone" d={v("physicianPhone")} />
      <F label="Pharmacy" name="pharmacy" d={v("pharmacy")} />
      <F label="Emergency contact" name="emergencyContact" d={v("emergencyContact")} />
      <F label="Diet / swallowing notes" name="dietNotes" d={v("dietNotes")} wide />
      <F label="How they like to take meds (shown at med pass)" name="passNotes" d={v("passNotes")} wide />
    </div>
  );
}

function F({ label, name, d, type = "text", required, wide }: { label: string; name: string; d?: string; type?: string; required?: boolean; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label className="label">{label}</label>
      <input name={name} type={type} defaultValue={d} required={required} className="input" />
    </div>
  );
}
