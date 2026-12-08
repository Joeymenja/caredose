// Fake demo data only. Every name here is invented.
process.env.TZ = process.env.FACILITY_TZ || "America/New_York";

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { slotsForDay, startOfDay, addDays, currentShiftWindow } from "../src/lib/schedule";
import { careLevelFor, planFromScores } from "../src/lib/assessment";

const db = new PrismaClient();

async function main() {
  // wipe (dev only)
  for (const m of [
    db.auditLog, db.adlEntry, db.carePlanItem, db.assessment, db.vitalSign, db.incident, db.shiftCountLine, db.shiftCount, db.inventoryEvent, db.administration,
    db.shiftNote, db.medOrder, db.resident, db.user,
  ] as unknown as { deleteMany: () => Promise<unknown> }[]) await m.deleteMany();

  const hash = await bcrypt.hash("demo1234", 10);
  const mk = (name: string, initials: string, username: string, role: string) =>
    db.user.create({ data: { name, initials, username, role, passwordHash: hash } });
  const admin = await mk("Avery Admin", "AA", "admin", "ADMIN");
  const nurse = await mk("Nina Okafor, RN", "NO", "nina", "NURSE");
  const tech = await mk("Marco Diaz", "MD", "marco", "MEDTECH");
  const tech2 = await mk("Priya Shah", "PS", "priya", "MEDTECH");
  await mk("Val Reyes", "VR", "val", "VIEWER");
  const staff = [tech, tech2, nurse];

  const residents = [
    { firstName: "Harold", lastName: "Whitcomb", dob: "1938-03-14", room: "101", wing: "Maple", avatarColor: "#0f766e", allergies: "Penicillin", diagnoses: "Hypertension, atrial fibrillation, mild dementia", codeStatus: "DNR", physician: "Dr. L. Ramos", sex: "M" },
    { firstName: "Edith", lastName: "Marchetti", preferredName: "Edie", dob: "1941-07-02", room: "102", wing: "Maple", avatarColor: "#7c3aed", allergies: "Sulfa drugs, shellfish", diagnoses: "Type 2 diabetes, osteoarthritis", physician: "Dr. L. Ramos", sex: "F" },
    { firstName: "Walter", lastName: "Osei", dob: "1935-11-21", room: "104", wing: "Maple", avatarColor: "#b45309", allergies: "NKDA", diagnoses: "Parkinson's disease, depression", physician: "Dr. K. Brandt", sex: "M" },
    { firstName: "Margaret", lastName: "Lindqvist", preferredName: "Peggy", dob: "1944-01-30", room: "201", wing: "Birch (memory care)", avatarColor: "#be185d", allergies: "Codeine", diagnoses: "Alzheimer's disease, insomnia, anxiety", codeStatus: "DNR", physician: "Dr. K. Brandt", sex: "F" },
    { firstName: "Raymond", lastName: "Fujita", dob: "1939-05-09", room: "203", wing: "Birch (memory care)", avatarColor: "#1d4ed8", allergies: "NKDA", diagnoses: "Vascular dementia, chronic pain, CHF", physician: "Dr. L. Ramos", sex: "M" },
    { firstName: "Dolores", lastName: "Abernathy-Cruz", dob: "1946-09-17", room: "105", wing: "Maple", avatarColor: "#15803d", allergies: "Latex", diagnoses: "COPD, hypothyroidism", physician: "Dr. S. Mensah", sex: "F" },
  ];

  const created = [];
  for (const r of residents) {
    created.push(
      await db.resident.create({
        data: {
          ...r,
          dob: new Date(r.dob + "T12:00:00"),
          pharmacy: "Riverside Community Pharmacy (demo)",
          physicianPhone: "555-0100",
          emergencyContact: "Family contact (demo) 555-0199",
          admittedAt: addDays(new Date(), -200),
        },
      }),
    );
  }
  const [harold, edith, walter, peggy, ray, dolores] = created;

  type O = Parameters<typeof db.medOrder.create>[0]["data"];
  const base = { startDate: addDays(new Date(), -60), prescriber: "Dr. L. Ramos", createdById: nurse.id };
  const orders: Array<Omit<O, "resident" | "createdBy"> & { residentId: string }> = [
    { residentId: harold.id, drugName: "Lisinopril", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", indication: "Blood pressure", requiredVitals: "BP", holdSbpBelow: 100, quantityOnHand: 24 },
    { residentId: harold.id, drugName: "Metoprolol tartrate", strength: "25 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", indication: "Atrial fibrillation", requiredVitals: "BP,PULSE", holdPulseBelow: 60, holdSbpBelow: 100, quantityOnHand: 5, refillThreshold: 10 },
    { residentId: harold.id, drugName: "Apixaban", strength: "5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", indication: "Stroke prevention (AFib)", instructions: "Watch for bruising or bleeding", quantityOnHand: 40 },
    { residentId: harold.id, drugName: "Acetaminophen", strength: "500 mg", form: "tablet", route: "PO", doseText: "2 tablets", doseUnits: 2, type: "PRN", frequencyText: "Every 6 hours as needed", prnMinHours: 6, prnMaxPerDay: 4, indication: "Mild pain or fever", requiredVitals: "PAIN", quantityOnHand: 80 },
    { residentId: edith.id, drugName: "Metformin", strength: "500 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,17:00", frequencyText: "Twice daily with meals", indication: "Type 2 diabetes", instructions: "Give with food", requiredVitals: "BG", holdBgBelow: 70, quantityOnHand: 50 },
    { residentId: edith.id, drugName: "Insulin glargine", strength: "100 units/mL", form: "injection", route: "SubQ", doseText: "12 units", doseUnits: 0, type: "SCHEDULED", times: "21:00", frequencyText: "Nightly", indication: "Type 2 diabetes", requiredVitals: "BG", holdBgBelow: 80, instructions: "Rotate injection sites", quantityOnHand: 1 },
    { residentId: edith.id, drugName: "Meloxicam", strength: "7.5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", indication: "Osteoarthritis", quantityOnHand: 3, refillThreshold: 7 },
    { residentId: walter.id, drugName: "Carbidopa/levodopa", strength: "25/100 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "07:00,11:00,15:00,19:00", frequencyText: "Four times daily", indication: "Parkinson's disease", instructions: "Time critical. Give on schedule.", quantityOnHand: 60, prescriber: "Dr. K. Brandt" },
    { residentId: walter.id, drugName: "Sertraline", strength: "50 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", indication: "Depression", quantityOnHand: 28, prescriber: "Dr. K. Brandt" },
    { residentId: peggy.id, drugName: "Donepezil", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "20:00", frequencyText: "Nightly", indication: "Alzheimer's disease", quantityOnHand: 30, prescriber: "Dr. K. Brandt" },
    { residentId: peggy.id, drugName: "Melatonin", strength: "3 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "21:00", frequencyText: "At bedtime", indication: "Insomnia", quantityOnHand: 45, prescriber: "Dr. K. Brandt" },
    { residentId: peggy.id, drugName: "Lorazepam", strength: "0.5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "PRN", frequencyText: "Every 8 hours as needed", prnMinHours: 8, prnMaxPerDay: 2, indication: "Severe anxiety or agitation", instructions: "Try redirection first. Document behavior.", controlled: true, schedule: "IV", quantityOnHand: 20, prescriber: "Dr. K. Brandt" },
    { residentId: ray.id, drugName: "Hydrocodone/acetaminophen", strength: "5/325 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", indication: "Chronic back pain", requiredVitals: "PAIN", controlled: true, schedule: "II", quantityOnHand: 28 },
    { residentId: ray.id, drugName: "Furosemide", strength: "20 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily in the morning", indication: "CHF", instructions: "Weigh daily before dose", requiredVitals: "BP", holdSbpBelow: 95, quantityOnHand: 30 },
    { residentId: ray.id, drugName: "Oxycodone", strength: "5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "PRN", frequencyText: "Every 6 hours as needed", prnMinHours: 6, prnMaxPerDay: 3, indication: "Breakthrough pain 6-10", requiredVitals: "PAIN", controlled: true, schedule: "II", quantityOnHand: 15 },
    { residentId: dolores.id, drugName: "Levothyroxine", strength: "75 mcg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "06:00", frequencyText: "Once daily, empty stomach", indication: "Hypothyroidism", instructions: "30-60 minutes before breakfast", quantityOnHand: 30, prescriber: "Dr. S. Mensah" },
    { residentId: dolores.id, drugName: "Tiotropium", strength: "18 mcg", form: "inhaler", route: "inhaled", doseText: "1 capsule inhaled", type: "SCHEDULED", times: "09:00", frequencyText: "Once daily", indication: "COPD", requiredVitals: "SPO2", quantityOnHand: 30, prescriber: "Dr. S. Mensah" },
    { residentId: edith.id, category: "TREATMENT", drugName: "Wound care, left heel", strength: "Hydrocolloid dressing", form: "dressing", route: "topical", doseText: "Clean with saline, apply new dressing", doseUnits: 0, type: "SCHEDULED", times: "10:00", frequencyText: "Every day", indication: "Stage 2 pressure injury, left heel", instructions: "Measure and describe wound every Monday", quantityOnHand: 1 },
    { residentId: ray.id, category: "TREATMENT", drugName: "Compression stockings", strength: "20-30 mmHg", form: "stockings", route: "topical", doseText: "Apply in AM, remove at HS", doseUnits: 0, type: "SCHEDULED", times: "08:00,21:00", frequencyText: "On in morning, off at bedtime", indication: "Lower leg edema (CHF)", quantityOnHand: 1 },
    { residentId: peggy.id, category: "TREATMENT", drugName: "Artificial tears", strength: "1.4%", form: "drops", route: "ophthalmic", doseText: "1 drop each eye", doseUnits: 0, type: "SCHEDULED", times: "09:00,21:00", frequencyText: "Twice daily", indication: "Dry eyes", quantityOnHand: 1, prescriber: "Dr. K. Brandt" },
    { residentId: dolores.id, drugName: "Albuterol HFA", strength: "90 mcg/puff", form: "inhaler", route: "inhaled", doseText: "2 puffs", doseUnits: 0, type: "PRN", frequencyText: "Every 4 hours as needed", prnMinHours: 4, indication: "Shortness of breath or wheezing", requiredVitals: "SPO2", quantityOnHand: 1, prescriber: "Dr. S. Mensah" },
  ];

  const createdOrders = [];
  for (const o of orders) {
    const order = await db.medOrder.create({ data: { ...base, ...o } as O });
    createdOrders.push(order);
    await db.inventoryEvent.create({
      data: { orderId: order.id, type: "RECEIVED", quantity: order.quantityOnHand, balanceAfter: order.quantityOnHand, userId: nurse.id, note: "Opening stock (demo)", createdAt: addDays(new Date(), -11) },
    });
  }

  // Documented history for the last 10 days and earlier today (leaves some of today undocumented).
  const now = new Date();
  let i = 0;
  for (let d = -10; d <= 0; d++) {
    const day = addDays(startOfDay(now), d);
    for (const o of createdOrders) {
      for (const slot of slotsForDay(o, day)) {
        if (slot > now) continue;
        if (d === 0 && now.getTime() - slot.getTime() < 3 * 3600000) continue; // recent ones left for the demo
        i++;
        const by = staff[i % staff.length];
        const refused = i % 23 === 0;
        const held = !refused && i % 37 === 0 && o.requiredVitals !== "";
        const late = !refused && !held && i % 29 === 0;
        const vitals: Record<string, number> = {};
        if (o.requiredVitals.includes("BP")) { vitals.bpSys = 118 + (i % 20); vitals.bpDia = 72 + (i % 10); }
        if (o.requiredVitals.includes("PULSE")) vitals.pulse = 64 + (i % 15);
        if (o.requiredVitals.includes("BG")) vitals.bg = 110 + (i % 60);
        if (o.requiredVitals.includes("PAIN")) vitals.pain = i % 6;
        if (o.requiredVitals.includes("SPO2")) vitals.spo2 = 92 + (i % 6);
        const recordedAt = new Date(slot.getTime() + (late ? 95 : (i % 50) - 20) * 60000);
        await db.administration.create({
          data: {
            orderId: o.id, residentId: o.residentId, scheduledFor: slot, recordedAt, userId: by.id,
            status: refused ? "REFUSED" : held ? "HELD" : "GIVEN",
            late,
            reason: refused ? "Resident declined, re-approached once" : held ? "Nurse instructed hold" : null,
            note: late ? "Resident was in the shower at pass time" : null,
            vitals: Object.keys(vitals).length ? JSON.stringify(vitals) : null,
          },
        });
      }
    }
  }

  // A few PRN uses
  const oxy = createdOrders.find((o) => o.drugName === "Oxycodone")!;
  const tyl = createdOrders.find((o) => o.drugName === "Acetaminophen")!;
  await db.administration.create({
    data: { orderId: oxy.id, residentId: oxy.residentId, recordedAt: addDays(now, -1), userId: nurse.id, status: "GIVEN", reason: "Back pain 7/10 after physical therapy", vitals: JSON.stringify({ pain: 7 }), followUpDueAt: new Date(addDays(now, -1).getTime() + 3600000), followUpAt: new Date(addDays(now, -1).getTime() + 3700000), followUpById: nurse.id, followUpResult: "EFFECTIVE", followUpNote: "Pain 2/10, resting" },
  });
  const tylTime = new Date(now.getTime() - 90 * 60000);
  await db.administration.create({
    data: { orderId: tyl.id, residentId: tyl.residentId, recordedAt: tylTime, userId: tech.id, status: "GIVEN", reason: "Headache", vitals: JSON.stringify({ pain: 4 }), followUpDueAt: new Date(tylTime.getTime() + 60 * 60000) },
  });

  await db.shiftNote.create({ data: { userId: nurse.id, residentId: ray.id, priority: "HIGH", body: "Raymond's ankles more swollen today. Weight up 1.5 lb. Physician's office notified, awaiting callback." } });
  await db.shiftNote.create({ data: { userId: tech.id, residentId: peggy.id, body: "Peggy was restless after dinner; redirected with music and a walk, settled by 7:30. No PRN needed." } });
  await db.shiftNote.create({ data: { userId: tech2.id, body: "Pharmacy delivery expected tomorrow morning. Edith's meloxicam and Harold's metoprolol are low." } });

  // Assessments -> care plans
  const scoreSets: [typeof harold, Record<string, number>][] = [
    [harold, { BATHING: 1, DRESSING: 1, GROOMING: 1, TOILETING: 0, CONTINENCE: 0, MOBILITY: 1, EATING: 0, COGNITION: 1, BEHAVIOR: 0, FALL_RISK: 2, SKIN: 1, SLEEP: 1 }],
    [edith, { BATHING: 2, DRESSING: 1, GROOMING: 1, TOILETING: 1, CONTINENCE: 1, MOBILITY: 2, EATING: 0, COGNITION: 0, BEHAVIOR: 0, FALL_RISK: 1, SKIN: 2, SLEEP: 0 }],
    [walter, { BATHING: 2, DRESSING: 2, GROOMING: 2, TOILETING: 1, CONTINENCE: 1, MOBILITY: 2, EATING: 1, COGNITION: 1, BEHAVIOR: 1, FALL_RISK: 2, SKIN: 1, SLEEP: 1 }],
    [peggy, { BATHING: 2, DRESSING: 2, GROOMING: 2, TOILETING: 2, CONTINENCE: 2, MOBILITY: 1, EATING: 1, COGNITION: 3, BEHAVIOR: 2, FALL_RISK: 2, SKIN: 1, SLEEP: 3 }],
    [ray, { BATHING: 3, DRESSING: 2, GROOMING: 2, TOILETING: 2, CONTINENCE: 2, MOBILITY: 3, EATING: 1, COGNITION: 2, BEHAVIOR: 1, FALL_RISK: 3, SKIN: 2, SLEEP: 2 }],
    [dolores, { BATHING: 1, DRESSING: 0, GROOMING: 0, TOILETING: 0, CONTINENCE: 0, MOBILITY: 1, EATING: 0, COGNITION: 0, BEHAVIOR: 0, FALL_RISK: 1, SKIN: 0, SLEEP: 0 }],
  ];
  for (const [r, scores] of scoreSets) {
    const total = Object.values(scores).reduce((a, b) => a + b, 0);
    const level = careLevelFor(total);
    await db.assessment.create({ data: { residentId: r.id, type: "ADMISSION", answers: JSON.stringify(scores), totalScore: total, careLevel: level, userId: nurse.id, createdAt: addDays(now, -60) } });
    await db.resident.update({ where: { id: r.id }, data: { careLevel: level } });
    for (const item of planFromScores(scores)) await db.carePlanItem.create({ data: { ...item, residentId: r.id, createdAt: addDays(now, -60) } });
  }
  // A little charting already done this shift
  const { shift, shiftDate } = currentShiftWindow(now);
  const some = await db.carePlanItem.findMany({ where: { residentId: { in: [harold.id, dolores.id] } } });
  for (const it of some.filter((x) => x.shifts.split(",").includes(shift)).slice(0, 4))
    await db.adlEntry.create({ data: { itemId: it.id, residentId: it.residentId, shift, shiftDate, status: "DONE", assist: "SETUP", userId: tech.id } });

  // Vitals and weights over 30 days
  for (const [r, base] of [[harold, 176], [edith, 152], [walter, 161], [peggy, 128], [ray, 198], [dolores, 141]] as const) {
    for (let d = 30; d >= 1; d -= 3) {
      const swell = r.id === ray.id ? (30 - d) * 0.12 : 0;
      await db.vitalSign.create({
        data: { residentId: r.id, userId: nurse.id, takenAt: addDays(now, -d), bpSys: 112 + ((d * 7) % 24), bpDia: 68 + ((d * 3) % 12), pulse: 62 + ((d * 5) % 20), temp: Math.round((97.6 + (d % 4) * 0.3) * 10) / 10, spo2: 93 + (d % 5), resp: 16 + (d % 4), weight: Math.round((base + swell + ((d % 7) - 3) * 0.4) * 10) / 10, note: "Weekly vitals" },
      });
    }
  }

  // An open fall report
  await db.incident.create({
    data: { residentId: peggy.id, type: "FALL", occurredAt: addDays(now, -2), location: "Hallway outside room 201", description: "Resident found sitting on the floor in the hallway at 02:10, said she was looking for her husband. No one saw the fall.", injury: "Small bruise on right hip, no pain on movement", actionsTaken: "Vitals checked and normal. Assisted up with 2 staff. Neuro checks started. Redirected back to bed.", witnessed: false, familyNotified: addDays(now, -2), userId: tech2.id, followUp: "" },
  });

  await db.auditLog.create({ data: { userId: admin.id, action: "SEED", entity: "System", details: JSON.stringify({ note: "Demo data loaded" }) } });
  console.log(`Seeded ${created.length} residents, ${createdOrders.length} orders.`);
}

main().finally(() => db.$disconnect());
