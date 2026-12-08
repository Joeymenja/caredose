import { db } from "@/lib/db";

/** The signed-in user for server actions under test. */
export const session = { user: null as null | { id: string; role: string; name: string; initials: string } };

export async function resetDb() {
  for (const m of [
    db.auditLog, db.adlEntry, db.carePlanItem, db.assessment, db.vitalSign, db.incident, db.shiftCountLine, db.shiftCount,
    db.inventoryEvent, db.administration, db.shiftNote, db.medOrder, db.resident, db.user,
  ] as unknown as { deleteMany: () => Promise<unknown> }[]) await m.deleteMany();
}

export async function makeUser(username: string, role: string) {
  const bcrypt = (await import("bcryptjs")).default;
  return db.user.create({ data: { username, role, name: username, initials: username.slice(0, 2).toUpperCase(), passwordHash: await bcrypt.hash("pw123456", 4) } });
}

export async function makeResident(over: Record<string, unknown> = {}) {
  return db.resident.create({ data: { firstName: "Test", lastName: "Resident", dob: new Date("1940-01-01"), room: "1", wing: "A", ...over } });
}

export function hhmm(d: Date) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** A slot time exactly `minutesFromNow` away, rounded to the minute. */
export function slotAt(minutesFromNow: number) {
  const d = new Date(Date.now() + minutesFromNow * 60000);
  d.setSeconds(0, 0);
  return d;
}

export async function makeOrder(residentId: string, over: Record<string, unknown> = {}) {
  return db.medOrder.create({
    data: {
      residentId, drugName: "Testamine", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet",
      type: "SCHEDULED", times: "08:00", frequencyText: "daily", indication: "test", prescriber: "Dr. T",
      startDate: new Date(Date.now() - 3 * 86400000), quantityOnHand: 10, ...over,
    },
  });
}
