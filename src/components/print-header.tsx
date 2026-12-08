import { Avatar, residentName } from "@/components/ui";
import { age } from "@/lib/schedule";
import { db } from "@/lib/db";
import { Mark } from "@/components/logo";
import type { Resident } from "@prisma/client";

export async function PrintHeader({ title, r, subtitle }: { title: string; r: Resident; subtitle?: string }) {
  const home = r.homeId ? await db.home.findUnique({ where: { id: r.homeId } }) : null;
  return (
    <div className="mb-5 flex items-start gap-4 border-b-2 border-slate-800 pb-3">
      <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={64} />
      <div className="flex-1">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">{home ? `${home.name}${home.licenseNumber ? ` · License ${home.licenseNumber}` : ""}` : process.env.FACILITY_NAME || "CareDose"}</div>
        <div className="text-2xl font-semibold">{title}</div>
        <div className="text-sm">
          <b>{residentName(r)}</b> · DOB {r.dob.toLocaleDateString("en-US")} ({age(r.dob)} yrs) · Room {r.room} · Allergies: <b>{r.allergies}</b>
        </div>
        {subtitle && <div className="text-xs text-slate-600">{subtitle}</div>}
      </div>
      <div className="flex flex-col items-end gap-1 text-right text-xs text-slate-600">
        <Mark size={22} />
        Printed {new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
      </div>
    </div>
  );
}
