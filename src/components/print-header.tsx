import { Avatar, residentName } from "@/components/ui";
import { age } from "@/lib/schedule";
import type { Resident } from "@prisma/client";

export function PrintHeader({ title, r }: { title: string; r: Resident }) {
  return (
    <div className="mb-4 flex items-start gap-4 border-b-2 border-slate-800 pb-3">
      <Avatar photo={r.photo} first={r.firstName} last={r.lastName} color={r.avatarColor} size={64} />
      <div className="flex-1">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{process.env.FACILITY_NAME || "CareDose"}</div>
        <div className="text-xl font-bold">{title}</div>
        <div className="text-sm">
          <b>{residentName(r)}</b> · DOB {r.dob.toLocaleDateString("en-US")} ({age(r.dob)} yrs) · Room {r.room}, {r.wing}
        </div>
      </div>
      <div className="text-right text-xs text-slate-600">
        Printed {new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
      </div>
    </div>
  );
}
