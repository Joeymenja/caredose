import type { Resident } from "@prisma/client";

export function ResidentFields({ r }: { r?: Resident }) {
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
      <F label="Room" name="room" d={v("room")} required />
      <F label="Wing / unit" name="wing" d={v("wing")} required />
      <F label="Allergies (NKDA if none)" name="allergies" d={v("allergies") ?? "NKDA"} required wide />
      <F label="Diagnoses" name="diagnoses" d={v("diagnoses")} wide />
      <F label="Primary physician" name="physician" d={v("physician")} />
      <F label="Physician phone" name="physicianPhone" d={v("physicianPhone")} />
      <F label="Pharmacy" name="pharmacy" d={v("pharmacy")} />
      <F label="Emergency contact / POA" name="emergencyContact" d={v("emergencyContact")} />
      <F label="Diet / swallowing notes" name="dietNotes" d={v("dietNotes")} wide />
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
