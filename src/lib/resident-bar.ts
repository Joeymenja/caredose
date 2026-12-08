import type { ResidentBarData } from "@/components/resident-bar";

export function residentBarProps(r: { firstName: string; lastName: string; preferredName: string | null; avatarColor: string; photo: string | null; room: string; allergies: string; codeStatus: string }): ResidentBarData {
  return { first: r.firstName, last: r.lastName, preferred: r.preferredName, color: r.avatarColor, photo: r.photo, room: r.room, allergies: r.allergies, codeStatus: r.codeStatus };
}
