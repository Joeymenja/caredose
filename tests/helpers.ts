import { db } from "@/lib/db";

/** The signed-in user for server actions under test. */
export const session = { user: null as null | { id: string; role: string; name: string; initials: string; homes: { homeId: string; home: { id: string; active: boolean; name: string } }[] } };

let homeId: string | null = null;
/** Every test resident and user lives in one home unless a test says otherwise. */
export async function testHome() {
  if (homeId && (await db.home.findUnique({ where: { id: homeId } }))) return homeId;
  homeId = (await db.home.create({ data: { name: "Test House", type: "BHRF" } })).id;
  return homeId;
}

export async function resetDb() {
  for (const m of [
    db.auditLog, db.leavePassMed, db.leavePass, db.orderAck, db.trainingRecord, db.adlEntry, db.carePlanItem, db.assessment, db.vitalSign, db.incident, db.shiftCountLine, db.shiftCount,
    db.inventoryEvent, db.administration, db.shiftNote, db.medOrder, db.resident, db.userHome, db.home, db.user,
  ] as unknown as { deleteMany: () => Promise<unknown> }[]) await m.deleteMany();
}

export async function makeUser(username: string, role: string, opts: { trained?: boolean; pin?: string; home?: string | null } = {}) {
  const bcrypt = (await import("bcryptjs")).default;
  const home = opts.home === undefined ? await testHome() : opts.home;
  const u = await db.user.create({
    data: {
      username, role, name: username, initials: username.slice(0, 2).toUpperCase(), passwordHash: await bcrypt.hash("pw123456", 4),
      pinHash: opts.pin ? await bcrypt.hash(opts.pin, 4) : null,
      ...(home ? { homes: { create: [{ homeId: home }] } } : {}),
    },
  });
  if (opts.trained !== false && ["BHT", "MEDTECH"].includes(role))
    await db.trainingRecord.create({ data: { userId: u.id, kind: "MED_ASSIST", completedAt: new Date(Date.now() - 30 * 86400000), expiresAt: new Date(Date.now() + 300 * 86400000), loggedById: u.id } });
  return db.user.findUniqueOrThrow({ where: { id: u.id }, include: { homes: { include: { home: true } } } });
}

export async function makeResident(over: Record<string, unknown> = {}) {
  return db.resident.create({ data: { firstName: "Test", lastName: "Resident", dob: new Date("1990-01-01"), room: "1", wing: "A", homeId: await testHome(), ...over } });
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
      startDate: new Date(Date.now() - 3 * 86400000), changedAt: new Date(Date.now() - 30 * 86400000), quantityOnHand: 10, ...over,
    },
  });
}
