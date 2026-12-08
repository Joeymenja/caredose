// Fake demo data only. Every person, home and license number here is invented.
process.env.TZ = process.env.FACILITY_TZ || "America/Phoenix";

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { slotsForDay, startOfDay, addDays, currentShiftWindow } from "../src/lib/schedule";
import { careLevelFor, planFromScores } from "../src/lib/assessment";

const db = new PrismaClient();
const now = new Date();
const daysAgo = (d: number, h = 0) => new Date(now.getTime() - d * 86400000 - h * 3600000);

async function main() {
  for (const m of [
    db.formSubmission, db.formTemplate, db.message, db.threadMember, db.messageThread, db.calendarEvent, db.staffShift, db.document,
    db.auditLog, db.leavePassMed, db.leavePass, db.orderAck, db.trainingRecord, db.adlEntry, db.carePlanItem, db.assessment, db.vitalSign, db.incident,
    db.shiftCountLine, db.shiftCount, db.inventoryEvent, db.administration, db.shiftNote, db.medOrder, db.resident, db.userHome, db.home, db.user,
  ] as unknown as { deleteMany: () => Promise<unknown> }[]) await m.deleteMany();

  // ---------- Homes ----------
  const willow = await db.home.create({ data: { name: "Desert Willow House", type: "BHRF", licenseNumber: "BH-DEMO-0412", address: "1200 E Demo Ln, Phoenix, AZ", phone: "602-555-0140", beds: 10, color: "#2f7358" } });
  const paloverde = await db.home.create({ data: { name: "Palo Verde House", type: "BHRF", licenseNumber: "BH-DEMO-0518", address: "88 W Sample Rd, Mesa, AZ", phone: "480-555-0122", beds: 8, color: "#b65d37" } });
  const saguaro = await db.home.create({ data: { name: "Saguaro Assisted Living", type: "ALH", licenseNumber: "AL-DEMO-2207", address: "455 N Example Ave, Tempe, AZ", phone: "480-555-0177", beds: 10, color: "#5b6fa8" } });

  // ---------- Staff ----------
  const hash = await bcrypt.hash("demo1234", 10);
  const pin = await bcrypt.hash("2580", 10);
  const mk = (name: string, initials: string, username: string, role: string, homes: string[], withPin = true) =>
    db.user.create({ data: { name, initials, username, role, passwordHash: hash, pinHash: withPin ? pin : null, homes: { create: homes.map((homeId) => ({ homeId })) } } });
  const admin = await mk("Avery Morgan", "AM", "admin", "ADMIN", [willow.id, paloverde.id, saguaro.id]);
  const dana = await mk("Dana Whitfield, RN", "DW", "dana", "NURSE", [willow.id, paloverde.id, saguaro.id]);
  const jordan = await mk("Jordan Reyes, LPC", "JR", "jordan", "BHP", [willow.id, paloverde.id]);
  const tasha = await mk("Tasha Greene", "TG", "tasha", "BHT", [willow.id]);
  // Tasha is the house's med coordinator: she keeps the med list up to date.
  await db.user.update({ where: { id: tasha.id }, data: { canEnterOrders: true } });
  const marcus = await mk("Marcus Bell", "MB", "marcus", "BHT", [willow.id, paloverde.id]);
  const kim = await mk("Kim Nguyen", "KN", "kim", "BHT", [willow.id]);
  const luis = await mk("Luis Ortega", "LO", "luis", "BHT", [paloverde.id]);
  const newbie = await mk("Sam Carter", "SC", "sam", "BHT", [willow.id], false);
  const marco = await mk("Marco Diaz", "MD", "marco", "MEDTECH", [saguaro.id]);
  const priya = await mk("Priya Shah", "PS", "priya", "MEDTECH", [saguaro.id]);
  await mk("Val Reyes", "VR", "val", "VIEWER", [willow.id], false);

  // ---------- Training (med assistance is required before a BHT can sign for meds) ----------
  const train = (userId: string, kind: string, completedDaysAgo: number, validDays: number | null, note = "") =>
    db.trainingRecord.create({ data: { userId, kind, completedAt: daysAgo(completedDaysAgo), expiresAt: validDays ? daysAgo(completedDaysAgo - validDays) : null, note, loggedById: dana.id } });
  for (const u of [admin, dana, jordan]) {
    await train(u.id, "CPR", 150, 730);
    await train(u.id, "FIRST_AID", 150, 730);
    await train(u.id, "TB", 90, 365);
    await train(u.id, "FINGERPRINT", 500, 365 * 6);
    await train(u.id, "ORIENTATION", 500, null);
    await train(u.id, "MED_ASSIST", 150, 365, "Licensed / supervisory staff");
  }
  for (const u of [tasha, marcus, luis, marco, priya, newbie]) {
    await train(u.id, "MED_ASSIST", 120, 365, "Assistance in self-administration of medication, 8 hrs + skills check");
    await train(u.id, "CPR", 200, 730);
    await train(u.id, "FIRST_AID", 200, 730);
    await train(u.id, "FINGERPRINT", 400, 365 * 6, "Level 1 fingerprint clearance card");
    await train(u.id, "ORIENTATION", 400, null);
  }
  await train(tasha.id, "TB", 340, 365); // due soon
  await train(marcus.id, "TB", 100, 365);
  await train(luis.id, "TB", 60, 365);
  await train(marcus.id, "CPI", 90, 365, "De-escalation / crisis prevention");
  await train(tasha.id, "CPI", 300, 365);
  // Kim's med training lapsed: the app blocks her from signing doses until it's renewed.
  await train(kim.id, "MED_ASSIST", 375, 365, "Renewal class scheduled");
  await train(kim.id, "CPR", 100, 730);
  await train(kim.id, "TB", 380, 365);
  await train(kim.id, "FIRST_AID", 100, 730);
  await train(kim.id, "FINGERPRINT", 300, 365 * 6);
  await train(kim.id, "ORIENTATION", 380, null);
  await train(newbie.id, "TB", 20, 365);

  // ---------- Residents ----------
  const R = (homeId: string, d: Record<string, unknown>) =>
    db.resident.create({
      data: {
        homeId,
        pharmacy: "Sonoran Community Pharmacy (demo) 602-555-0190",
        physicianPhone: "602-555-0101",
        admittedAt: daysAgo(90),
        ...(d as object),
      } as Parameters<typeof db.resident.create>[0]["data"],
    });

  const jaylen = await R(willow.id, { firstName: "Jaylen", lastName: "Brooks", dob: new Date("2002-04-11T12:00:00"), sex: "M", room: "1A", wing: "North hall", avatarColor: "#2f7358", allergies: "NKDA", diagnoses: "Schizophrenia, cannabis use disorder (early remission)", physician: "Dr. Anika Patel (psychiatry)", psychiatrist: "Dr. Anika Patel", legalStatus: "Court-ordered treatment", guardian: "", emergencyContact: "Mother, Denise Brooks 602-555-0111", codeStatus: "Full code", admittedAt: daysAgo(64) });
  const maria = await R(willow.id, { firstName: "Maria", lastName: "Santos-Vega", preferredName: "Mari", dob: new Date("1989-09-03T12:00:00"), sex: "F", room: "2B", wing: "South hall", avatarColor: "#b65d37", allergies: "Lamotrigine (rash)", diagnoses: "Bipolar I disorder, hypothyroidism", physician: "Dr. Anika Patel (psychiatry)", psychiatrist: "Dr. Anika Patel", emergencyContact: "Sister, Ana Vega 480-555-0133", admittedAt: daysAgo(41) });
  const derek = await R(willow.id, { firstName: "Derek", lastName: "Halvorsen", dob: new Date("1981-01-22T12:00:00"), sex: "M", room: "1B", wing: "North hall", avatarColor: "#5b6fa8", allergies: "Penicillin", diagnoses: "Opioid use disorder (on MAT), major depressive disorder", physician: "Nora Castillo, PMHNP", psychiatrist: "Nora Castillo, PMHNP", emergencyContact: "Friend, Paul Ames 602-555-0144", dietNotes: "", admittedAt: daysAgo(23) });
  const aaliyah = await R(willow.id, { firstName: "Aaliyah", lastName: "Monroe", dob: new Date("1997-06-15T12:00:00"), sex: "F", room: "3A", wing: "South hall", avatarColor: "#8a5a9e", allergies: "Haloperidol (dystonic reaction)", diagnoses: "PTSD, major depressive disorder", physician: "Nora Castillo, PMHNP", psychiatrist: "Nora Castillo, PMHNP", emergencyContact: "Grandmother, Ruth Monroe 623-555-0155", selfAdminLevel: "INDEPENDENT", admittedAt: daysAgo(120) });
  const trevor = await R(willow.id, { firstName: "Trevor", lastName: "Lindgren", dob: new Date("1974-11-30T12:00:00"), sex: "M", room: "4A", wing: "North hall", avatarColor: "#3f7f8c", allergies: "NKDA", diagnoses: "Schizoaffective disorder, type 2 diabetes, hyperlipidemia", physician: "Dr. Anika Patel (psychiatry)", psychiatrist: "Dr. Anika Patel", legalStatus: "Guardian", guardian: "Public fiduciary (demo) 602-555-0166", emergencyContact: "Guardian 602-555-0166", dietNotes: "Diabetic diet. Encourage fluids and fiber (clozapine).", admittedAt: daysAgo(300) });
  const sofia = await R(willow.id, { firstName: "Sofia", lastName: "Ramirez", dob: new Date("1993-02-08T12:00:00"), sex: "F", room: "3B", wing: "South hall", avatarColor: "#a3772c", allergies: "Sulfa drugs", diagnoses: "Generalized anxiety disorder, alcohol use disorder (early remission)", physician: "Nora Castillo, PMHNP", psychiatrist: "Nora Castillo, PMHNP", emergencyContact: "Mother, Elena Ramirez 520-555-0177", status: "AWAY", awayReason: "Home pass with family", admittedAt: daysAgo(55) });

  const elijah = await R(paloverde.id, { firstName: "Elijah", lastName: "Turner", dob: new Date("1985-08-19T12:00:00"), sex: "M", room: "1", wing: "Main", avatarColor: "#6b7d3a", allergies: "NKDA", diagnoses: "Schizophrenia", physician: "Dr. Anika Patel (psychiatry)", psychiatrist: "Dr. Anika Patel", legalStatus: "Court-ordered treatment", emergencyContact: "Brother 480-555-0188" });
  const renee = await R(paloverde.id, { firstName: "Renee", lastName: "Whitaker", dob: new Date("1968-03-27T12:00:00"), sex: "F", room: "2", wing: "Main", avatarColor: "#9c4f5f", allergies: "Codeine", diagnoses: "Bipolar II disorder, hypertension", physician: "Nora Castillo, PMHNP", psychiatrist: "Nora Castillo, PMHNP", emergencyContact: "Daughter 480-555-0199" });
  const cody = await R(paloverde.id, { firstName: "Cody", lastName: "Park", dob: new Date("2004-12-01T12:00:00"), sex: "M", room: "3", wing: "Main", avatarColor: "#3d6fa3", allergies: "NKDA", diagnoses: "Major depressive disorder, ADHD", physician: "Nora Castillo, PMHNP", psychiatrist: "Nora Castillo, PMHNP", emergencyContact: "Father 602-555-0123" });

  const harold = await R(saguaro.id, { firstName: "Harold", lastName: "Whitcomb", dob: new Date("1938-03-14T12:00:00"), sex: "M", room: "101", wing: "Maple", avatarColor: "#2f7358", allergies: "Penicillin", diagnoses: "Hypertension, atrial fibrillation, mild dementia", codeStatus: "DNR", physician: "Dr. L. Ramos", emergencyContact: "Son 480-555-0102", admittedAt: daysAgo(200) });
  const edith = await R(saguaro.id, { firstName: "Edith", lastName: "Marchetti", preferredName: "Edie", dob: new Date("1941-07-02T12:00:00"), sex: "F", room: "102", wing: "Maple", avatarColor: "#8a5a9e", allergies: "Sulfa drugs, shellfish", diagnoses: "Type 2 diabetes, osteoarthritis", physician: "Dr. L. Ramos", emergencyContact: "Daughter 480-555-0103", admittedAt: daysAgo(200) });
  const peggy = await R(saguaro.id, { firstName: "Margaret", lastName: "Lindqvist", preferredName: "Peggy", dob: new Date("1944-01-30T12:00:00"), sex: "F", room: "201", wing: "Birch", avatarColor: "#b65d37", allergies: "Codeine", diagnoses: "Alzheimer's disease, insomnia, anxiety", codeStatus: "DNR", physician: "Dr. K. Brandt", emergencyContact: "Husband 480-555-0104", admittedAt: daysAgo(200) });

  // ---------- Orders ----------
  type O = Parameters<typeof db.medOrder.create>[0]["data"];
  type OD = Omit<O, "resident" | "createdBy"> & { residentId: string };
  const PATEL = "Dr. Anika Patel";
  const CAST = "Nora Castillo, PMHNP";
  const base = { startDate: daysAgo(60), createdById: dana.id, changedAt: daysAgo(40), changeSummary: "New order" };
  const orders: OD[] = [
    // Jaylen: monthly long-acting injection given at the clinic, plus side-effect med
    { residentId: jaylen.id, drugName: "Paliperidone palmitate (Invega Sustenna)", strength: "234 mg", form: "injection", route: "IM", doseText: "234 mg IM", doseUnits: 0, type: "INJECTION", injectionDays: 28, psychotropic: true, indication: "Schizophrenia", instructions: "Given at Valley Clinic injection room. Rotate deltoid/gluteal sites. BHT escorts and records.", prescriber: PATEL, quantityOnHand: 0, refillThreshold: 0, startDate: daysAgo(53) },
    { residentId: jaylen.id, drugName: "Benztropine", strength: "1 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", indication: "Prevent muscle stiffness from antipsychotic", prescriber: PATEL, quantityOnHand: 42 },
    { residentId: jaylen.id, drugName: "Hydroxyzine HCl", strength: "25 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "PRN", frequencyText: "Every 6 hours as needed", prnMinHours: 6, prnMaxPerDay: 3, prnFollowUpMins: 60, psychotropic: true, indication: "Anxiety", instructions: "Offer coping skills first (breathing, walk, music). Rate anxiety before and after.", prescriber: PATEL, quantityOnHand: 30 },
    // Maria: lithium (high alert), quetiapine just increased
    { residentId: maria.id, drugName: "Lithium carbonate", strength: "300 mg", form: "capsule", route: "PO", doseText: "1 capsule", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily with food", psychotropic: true, highAlert: "LITHIUM", indication: "Bipolar I disorder", instructions: "Give with food and a full glass of water. Report vomiting, diarrhea, tremor or confusion right away. Lithium level due every 3 months (next: Dec 15).", prescriber: PATEL, quantityOnHand: 50 },
    { residentId: maria.id, drugName: "Quetiapine", strength: "200 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "21:00", frequencyText: "At bedtime", psychotropic: true, indication: "Bipolar I disorder / sleep", instructions: "May cause drowsiness and dizziness on standing.", prescriber: PATEL, quantityOnHand: 26, changedAt: daysAgo(1, 3), changeSummary: "Dose increased from 100 mg to 200 mg at bedtime (Dr. Patel, after appointment)" },
    { residentId: maria.id, drugName: "Levothyroxine", strength: "50 mcg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "06:30", frequencyText: "Once daily, empty stomach", indication: "Hypothyroidism (lithium related)", instructions: "30-60 minutes before breakfast", prescriber: PATEL, quantityOnHand: 6, refillThreshold: 7 },
    { residentId: maria.id, drugName: "Trazodone", strength: "50 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "PRN", frequencyText: "At bedtime as needed", prnMinHours: 20, prnMaxPerDay: 1, psychotropic: true, indication: "Insomnia", prescriber: PATEL, quantityOnHand: 14 },
    // Derek: MAT (controlled), antidepressant, new PRN
    { residentId: derek.id, drugName: "Buprenorphine/naloxone (Suboxone film)", strength: "8 mg/2 mg", form: "film", route: "SL", doseText: "1 film under tongue", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", highAlert: "MAT", controlled: true, schedule: "III", indication: "Opioid use disorder", instructions: "Observe until fully dissolved (5-10 min). No food or drink until dissolved. Check mouth after.", prescriber: CAST, quantityOnHand: 21 },
    { residentId: derek.id, drugName: "Sertraline", strength: "100 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", psychotropic: true, indication: "Major depressive disorder", prescriber: CAST, quantityOnHand: 24 },
    { residentId: derek.id, drugName: "Ibuprofen", strength: "400 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "PRN", frequencyText: "Every 6 hours as needed", prnMinHours: 6, prnMaxPerDay: 4, requiredVitals: "PAIN", indication: "Mild to moderate pain", instructions: "Give with food.", prescriber: CAST, quantityOnHand: 40, changedAt: daysAgo(0, 5), changeSummary: "New order: ibuprofen for back pain (Nora Castillo, PMHNP)", startDate: daysAgo(0, 5) },
    // Aaliyah: self-administers independently, monitored
    { residentId: aaliyah.id, drugName: "Fluoxetine", strength: "40 mg", form: "capsule", route: "PO", doseText: "1 capsule", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily in the morning", psychotropic: true, indication: "PTSD / depression", prescriber: CAST, quantityOnHand: 30 },
    { residentId: aaliyah.id, drugName: "Prazosin", strength: "2 mg", form: "capsule", route: "PO", doseText: "1 capsule", type: "SCHEDULED", times: "21:00", frequencyText: "At bedtime", requiredVitals: "BP", holdSbpBelow: 90, indication: "Trauma nightmares", instructions: "Check blood pressure first. Hold and call if top number is under 90. Stand up slowly.", prescriber: CAST, quantityOnHand: 30 },
    { residentId: aaliyah.id, drugName: "Hydroxyzine pamoate", strength: "25 mg", form: "capsule", route: "PO", doseText: "1 capsule", type: "PRN", frequencyText: "Every 8 hours as needed", prnMinHours: 8, prnMaxPerDay: 2, psychotropic: true, indication: "Anxiety / panic", instructions: "Offer grounding skills first.", prescriber: CAST, quantityOnHand: 20 },
    // Trevor: clozapine (high alert) + diabetes
    { residentId: trevor.id, drugName: "Clozapine", strength: "200 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", psychotropic: true, highAlert: "CLOZAPINE", indication: "Schizoaffective disorder", instructions: "Blood work (ANC) every month: next draw Dec 18. Report fever, sore throat, chest pain, fast heartbeat, or no bowel movement in 2 days.", prescriber: PATEL, quantityOnHand: 34 },
    { residentId: trevor.id, drugName: "Metformin", strength: "500 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,17:00", frequencyText: "Twice daily with meals", requiredVitals: "BG", holdBgBelow: 70, indication: "Type 2 diabetes", instructions: "Give with food. Check blood sugar first.", prescriber: PATEL, quantityOnHand: 48 },
    { residentId: trevor.id, drugName: "Docusate sodium", strength: "100 mg", form: "capsule", route: "PO", doseText: "1 capsule", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", indication: "Constipation prevention (clozapine)", prescriber: PATEL, quantityOnHand: 4, refillThreshold: 10 },
    { residentId: trevor.id, drugName: "Olanzapine ODT", strength: "5 mg", form: "tablet", route: "PO", doseText: "1 tablet, dissolves on tongue", type: "PRN", frequencyText: "Every 8 hours as needed", prnMinHours: 8, prnMaxPerDay: 2, prnFollowUpMins: 60, psychotropic: true, indication: "Severe agitation", instructions: "Only after verbal de-escalation has been tried. Document behavior before and after. Notify BHP.", prescriber: PATEL, quantityOnHand: 10 },
    // Sofia: currently on home pass
    { residentId: sofia.id, drugName: "Buspirone", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,14:00,20:00", frequencyText: "Three times daily", psychotropic: true, indication: "Generalized anxiety disorder", prescriber: CAST, quantityOnHand: 33 },
    { residentId: sofia.id, drugName: "Naltrexone", strength: "50 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", highAlert: "MAT", indication: "Alcohol use disorder", instructions: "Carries a wallet card. Must not receive opioid pain medicine.", prescriber: CAST, quantityOnHand: 18 },

    // Palo Verde
    { residentId: elijah.id, drugName: "Aripiprazole extended-release (Abilify Maintena)", strength: "400 mg", form: "injection", route: "IM", doseText: "400 mg IM", doseUnits: 0, type: "INJECTION", injectionDays: 28, psychotropic: true, indication: "Schizophrenia", instructions: "Given at Valley Clinic. Must be within 26-30 days of last shot.", prescriber: PATEL, quantityOnHand: 0, refillThreshold: 0 },
    { residentId: elijah.id, drugName: "Propranolol", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", requiredVitals: "PULSE", holdPulseBelow: 55, indication: "Akathisia (restlessness)", prescriber: PATEL, quantityOnHand: 40 },
    { residentId: renee.id, drugName: "Lurasidone", strength: "40 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "18:00", frequencyText: "Once daily with dinner", psychotropic: true, indication: "Bipolar II depression", instructions: "Must be taken with at least 350 calories of food.", prescriber: CAST, quantityOnHand: 30 },
    { residentId: renee.id, drugName: "Amlodipine", strength: "5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", requiredVitals: "BP", holdSbpBelow: 100, indication: "Hypertension", prescriber: CAST, quantityOnHand: 28 },
    { residentId: cody.id, drugName: "Bupropion XL", strength: "300 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily in the morning", psychotropic: true, indication: "Depression / ADHD", instructions: "Swallow whole. Do not crush.", prescriber: CAST, quantityOnHand: 25 },
    { residentId: cody.id, drugName: "Melatonin", strength: "3 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "21:30", frequencyText: "At bedtime", indication: "Sleep", prescriber: CAST, quantityOnHand: 60 },

    // Saguaro assisted living
    { residentId: harold.id, drugName: "Lisinopril", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", indication: "Blood pressure", requiredVitals: "BP", holdSbpBelow: 100, prescriber: "Dr. L. Ramos", quantityOnHand: 24 },
    { residentId: harold.id, drugName: "Apixaban", strength: "5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,20:00", frequencyText: "Twice daily", highAlert: "ANTICOAG", indication: "Stroke prevention (AFib)", instructions: "Watch for bruising or bleeding", prescriber: "Dr. L. Ramos", quantityOnHand: 40 },
    { residentId: harold.id, drugName: "Acetaminophen", strength: "500 mg", form: "tablet", route: "PO", doseText: "2 tablets", doseUnits: 2, type: "PRN", frequencyText: "Every 6 hours as needed", prnMinHours: 6, prnMaxPerDay: 4, indication: "Mild pain or fever", requiredVitals: "PAIN", prescriber: "Dr. L. Ramos", quantityOnHand: 80 },
    { residentId: edith.id, drugName: "Metformin", strength: "500 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "08:00,17:00", frequencyText: "Twice daily with meals", indication: "Type 2 diabetes", requiredVitals: "BG", holdBgBelow: 70, prescriber: "Dr. L. Ramos", quantityOnHand: 50 },
    { residentId: edith.id, category: "TREATMENT", drugName: "Wound care, left heel", strength: "Hydrocolloid dressing", form: "dressing", route: "topical", doseText: "Clean with saline, apply new dressing", doseUnits: 0, type: "SCHEDULED", times: "10:00", frequencyText: "Every day", indication: "Stage 2 pressure injury, left heel", prescriber: "Dr. L. Ramos", quantityOnHand: 1 },
    { residentId: peggy.id, drugName: "Donepezil", strength: "10 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "SCHEDULED", times: "20:00", frequencyText: "Nightly", indication: "Alzheimer's disease", prescriber: "Dr. K. Brandt", quantityOnHand: 30 },
    { residentId: peggy.id, drugName: "Lorazepam", strength: "0.5 mg", form: "tablet", route: "PO", doseText: "1 tablet", type: "PRN", frequencyText: "Every 8 hours as needed", prnMinHours: 8, prnMaxPerDay: 2, psychotropic: true, controlled: true, schedule: "IV", indication: "Severe anxiety or agitation", instructions: "Try redirection first. Document behavior.", prescriber: "Dr. K. Brandt", quantityOnHand: 20 },
  ];

  // What each pill looks like (demo descriptions), shown at the med pass so staff can spot a wrong pill.
  const LOOKS: Record<string, string> = {
    Benztropine: "White round tablet", "Lithium carbonate": "Pink and white capsule", Quetiapine: "White round tablet", Levothyroxine: "Orange oval tablet",
    "Buprenorphine/naloxone (Suboxone film)": "Orange film in foil pouch", Sertraline: "Light blue oval tablet", Fluoxetine: "Green and off-white capsule",
    Prazosin: "Pink and white capsule", Clozapine: "Pale yellow round tablet", Metformin: "White oval tablet", "Docusate sodium": "Red soft gel",
    Buspirone: "White rectangular tablet, scored", Naltrexone: "Yellow oval tablet", Propranolol: "Orange round tablet", Lurasidone: "White round tablet",
    Amlodipine: "White octagon tablet", "Bupropion XL": "Cream round tablet, don't crush", Melatonin: "Small white tablet", Lisinopril: "Pink round tablet",
    Apixaban: "Pink oval tablet", Donepezil: "Yellow round tablet", "Hydroxyzine HCl": "White round tablet", Trazodone: "White round tablet, scored",
  };
  const created: Awaited<ReturnType<typeof db.medOrder.create>>[] = [];
  const admitted = new Map([jaylen, maria, derek, aaliyah, trevor, sofia, elijah, renee, cody, harold, edith, peggy].map((r) => [r.id, r.admittedAt]));
  for (const o of orders) {
    const adm = admitted.get(o.residentId)!;
    const start = o.startDate ? new Date(o.startDate as Date) : base.startDate;
    const appearance = LOOKS[o.drugName as string] ?? "";
    // Demo barcodes (made-up NDCs in the 99999 test range), so "Scan a med card" can be tried.
    const ndc = o.drugName === "Sertraline" ? "99999010001" : o.drugName === "Benztropine" ? "99999010002" : o.drugName === "Lithium carbonate" ? "99999010003" : null;
    // Everything already on file was checked by a second staff member, except brand-new orders.
    const isNew = (o.changedAt as Date | undefined) && (o.changedAt as Date) > daysAgo(1) && String(o.changeSummary ?? "").startsWith("New order");
    const checked = isNew ? {} : { verifiedById: tasha.id, verifiedAt: daysAgo(38) };
    const rxNumber = `RX${String(700000 + created.length * 137).slice(0, 7)}`;
    const order = await db.medOrder.create({ data: { ...base, appearance, ndc, rxNumber, ...checked, ...o, startDate: start < adm ? adm : start } as O });
    created.push(order);
    if (order.type !== "INJECTION")
      await db.inventoryEvent.create({ data: { orderId: order.id, type: "RECEIVED", quantity: order.quantityOnHand, balanceAfter: order.quantityOnHand, userId: dana.id, note: "Pharmacy delivery (demo)", createdAt: daysAgo(14) } });
  }
  const byName = (n: string, rid?: string) => created.find((o) => o.drugName.startsWith(n) && (!rid || o.residentId === rid))!;

  // Everyone has acknowledged the older orders; recent changes are still waiting on some staff.
  for (const o of created) {
    const users = [tasha, marcus, kim, luis, marco, priya, jordan, dana];
    for (const u of users) {
      if (o.changedAt > daysAgo(2) && u.id !== dana.id && !(u.id === marcus.id && o.drugName.startsWith("Quetiapine"))) continue;
      await db.orderAck.create({ data: { orderId: o.id, userId: u.id, ackAt: new Date(Math.max(o.changedAt.getTime() + 3600000, daysAgo(39).getTime())) } });
    }
  }

  // ---------- Documented history: 30 days ----------
  const homeStaff: Record<string, typeof tasha[]> = { [willow.id]: [tasha, marcus, tasha, marcus, dana], [paloverde.id]: [luis, marcus, luis], [saguaro.id]: [marco, priya, dana] };
  const residentHome = new Map([jaylen, maria, derek, aaliyah, trevor, sofia, elijah, renee, cody, harold, edith, peggy].map((r) => [r.id, r.homeId!]));
  const passStart = daysAgo(1, 4);
  let i = 0;
  for (let d = -30; d <= 0; d++) {
    const day = addDays(startOfDay(now), d);
    for (const o of created) {
      if (o.type !== "SCHEDULED") continue;
      for (const slot of slotsForDay(o, day)) {
        if (slot > now || slot < o.startDate) continue;
        if (d === 0 && now.getTime() - slot.getTime() < 2.5 * 3600000) continue; // leave the current pass open
        i++;
        const team = homeStaff[residentHome.get(o.residentId)!];
        const by = team[i % team.length];
        const onPass = o.residentId === sofia.id && slot >= passStart;
        // Realistic patterns: Jaylen often skips evening benztropine; Trevor sometimes refuses metformin.
        const refused =
          !onPass &&
          ((o.drugName.startsWith("Benztropine") && slot.getHours() === 20 && d % 3 === 0) ||
            (o.drugName.startsWith("Metformin") && o.residentId === trevor.id && (d + slot.getHours()) % 5 === 0) ||
            i % 41 === 0);
        const held = !onPass && !refused && o.requiredVitals !== "" && i % 31 === 0;
        const late = !onPass && !refused && !held && i % 27 === 0;
        const vitals: Record<string, number> = {};
        if (o.requiredVitals.includes("BP")) { vitals.bpSys = (held ? 86 : 104) + (i % 22); vitals.bpDia = 64 + (i % 12); }
        if (o.requiredVitals.includes("PULSE")) vitals.pulse = 62 + (i % 18);
        if (o.requiredVitals.includes("BG")) vitals.bg = held ? 66 : 112 + (i % 70);
        if (o.requiredVitals.includes("PAIN")) vitals.pain = i % 5;
        const recordedAt = new Date(slot.getTime() + (late ? 88 : (i % 40) - 15) * 60000);
        if (onPass) {
          await db.administration.create({ data: { orderId: o.id, residentId: o.residentId, scheduledFor: slot, recordedAt: slot, userId: tasha.id, status: "AWAY", reason: "On home pass. Dose sent with responsible party.", rightsChecked: false } });
          continue;
        }
        await db.administration.create({
          data: {
            orderId: o.id, residentId: o.residentId, scheduledFor: slot, recordedAt, userId: by.id,
            status: refused ? "REFUSED" : held ? "HELD" : "GIVEN",
            late, rightsChecked: !refused, observed: !refused && !held,
            reason: refused
              ? o.drugName.startsWith("Benztropine") ? "Said he doesn't need it at night. Educated on purpose; re-offered once." : o.drugName.startsWith("Metformin") ? "Upset stomach, declined. Offered with snack." : "Declined, re-approached after 30 minutes, still declined."
              : held ? (vitals.bg ? "Blood sugar 66, below hold limit. Juice given, nurse notified." : "Blood pressure below hold limit. Nurse notified.") : null,
            note: late ? "Resident was at group / outing at pass time" : null,
            vitals: Object.keys(vitals).length ? JSON.stringify(vitals) : null,
          },
        });
      }
    }
  }

  // ---------- PRN uses with before/after ratings ----------
  const prn = async (name: string, rid: string, at: Date, by: { id: string }, reason: string, before: number, after: number | null, result?: string) => {
    const o = byName(name, rid);
    const due = new Date(at.getTime() + o.prnFollowUpMins * 60000);
    await db.administration.create({
      data: {
        orderId: o.id, residentId: rid, recordedAt: at, userId: by.id, status: "GIVEN", reason, prnBefore: before, rightsChecked: true, observed: true, followUpDueAt: due,
        ...(after !== null ? { prnAfter: after, followUpAt: new Date(due.getTime() + 5 * 60000), followUpById: by.id, followUpResult: result ?? (after <= before - 3 ? "EFFECTIVE" : after < before ? "PARTIAL" : "NOT_EFFECTIVE"), followUpNote: after <= 3 ? "Calm, engaged in group afterwards" : "Still somewhat anxious, used breathing skills" } : {}),
      },
    });
  };
  await prn("Hydroxyzine HCl", jaylen.id, daysAgo(9, 3), tasha, "Anxious and pacing after phone call with family. Breathing exercise tried first.", 7, 3);
  await prn("Hydroxyzine HCl", jaylen.id, daysAgo(5, 6), marcus, "Restless, said voices were louder. Walk outside tried first.", 8, 5);
  await prn("Hydroxyzine HCl", jaylen.id, daysAgo(2, 2), tasha, "Worried about court date. Talked with BHT first.", 6, 2);
  await prn("Trazodone", maria.id, daysAgo(6, 10), marcus, "Could not sleep, racing thoughts", 7, 2);
  await prn("Trazodone", maria.id, daysAgo(3, 10), tasha, "Trouble falling asleep", 6, 3);
  await prn("Hydroxyzine pamoate", aaliyah.id, daysAgo(4, 1), tasha, "Panic symptoms after a trigger on TV. Grounding tried first.", 8, 3);
  await prn("Olanzapine ODT", trevor.id, daysAgo(7, 5), marcus, "Yelling and slamming doors, verbal de-escalation x15 min unsuccessful. BHP notified.", 9, 4);
  await prn("Ibuprofen", derek.id, new Date(now.getTime() - 100 * 60000), tasha, "Lower back pain after basketball", 6, null);
  await prn("Lorazepam", peggy.id, daysAgo(3, 2), marco, "Agitated, calling out for husband; music and walk tried first", 7, 3);

  // ---------- Injections given at clinic ----------
  const inv = byName("Paliperidone", jaylen.id);
  for (const d of [53, 25]) await db.administration.create({ data: { orderId: inv.id, residentId: jaylen.id, recordedAt: daysAgo(d), userId: tasha.id, status: "GIVEN", rightsChecked: true, injectionSite: d === 53 ? "Left deltoid" : "Right deltoid", givenAt: "Valley Clinic (demo)", note: "Escorted by BHT. Tolerated well." } });
  const abil = byName("Aripiprazole", elijah.id);
  await db.administration.create({ data: { orderId: abil.id, residentId: elijah.id, recordedAt: daysAgo(30), userId: luis.id, status: "GIVEN", rightsChecked: true, injectionSite: "Left gluteal", givenAt: "Valley Clinic (demo)" } });

  // ---------- Home passes ----------
  const pass = await db.leavePass.create({
    data: { residentId: sofia.id, destination: "Mother's home, Tucson", responsibleParty: "Elena Ramirez (mother) 520-555-0177", departAt: passStart, expectedReturn: new Date(now.getTime() + 30 * 3600000), outById: tasha.id, note: "Approved by BHP. Family reviewed med times." },
  });
  await db.leavePassMed.create({ data: { passId: pass.id, orderId: byName("Buspirone", sofia.id).id, qtySent: 9 } });
  await db.leavePassMed.create({ data: { passId: pass.id, orderId: byName("Naltrexone", sofia.id).id, qtySent: 3 } });
  const past = await db.leavePass.create({
    data: { residentId: aaliyah.id, destination: "Grandmother's home, Glendale", responsibleParty: "Ruth Monroe (grandmother)", departAt: daysAgo(12), expectedReturn: daysAgo(11), returnedAt: daysAgo(11, -1), outById: marcus.id, inById: tasha.id, returnNote: "Returned on time. All doses taken per grandmother; counts match." },
  });
  await db.leavePassMed.create({ data: { passId: past.id, orderId: byName("Fluoxetine", aaliyah.id).id, qtySent: 2, qtyReturned: 1 } });
  await db.leavePassMed.create({ data: { passId: past.id, orderId: byName("Prazosin", aaliyah.id).id, qtySent: 2, qtyReturned: 1 } });

  // ---------- Controlled counts at handoff ----------
  const controlledOrders = created.filter((o) => o.controlled && o.residentId !== peggy.id);
  for (const [d, h, a, b] of [[6, 2, tasha, marcus], [5, 14, marcus, tasha], [3, 3, tasha, dana], [2, 15, marcus, kim], [1, 2, tasha, marcus], [0, 9, marcus, tasha]] as const) {
    await db.shiftCount.create({
      data: {
        homeId: willow.id, outgoingId: a.id, incomingId: b.id, createdAt: daysAgo(d, h), discrepancies: 0,
        lines: { create: controlledOrders.map((o) => ({ orderId: o.id, expected: o.quantityOnHand + d, counted: o.quantityOnHand + d })) },
      },
    });
  }

  // ---------- How residents like to take meds ----------
  await db.resident.update({ where: { id: jaylen.id }, data: { passNotes: "Takes pills one at a time with apple juice. Do better if you explain what each one is for." } });
  await db.resident.update({ where: { id: trevor.id }, data: { passNotes: "Check blood sugar first, then meds with breakfast. Likes the cup handed to him, not set down." } });
  await db.resident.update({ where: { id: maria.id }, data: { passNotes: "Prefers to be called Mari. Takes lithium with food and a full glass of water." } });

  // ---------- A refusal from this pass, waiting to be offered again ----------
  {
    const cutoff = new Date(now.getTime() - 2.5 * 3600000);
    const willowIds = new Set([jaylen.id, maria.id, derek.id, trevor.id]);
    outer: for (const o of created) {
      if (o.type !== "SCHEDULED" || !willowIds.has(o.residentId) || o.requiredVitals) continue;
      for (const slot of slotsForDay(o, startOfDay(now))) {
        if (slot <= now && slot >= cutoff) {
          await db.administration.create({ data: { orderId: o.id, residentId: o.residentId, scheduledFor: slot, recordedAt: new Date(slot.getTime() + 10 * 60000), userId: marcus.id, status: "REFUSED", reason: "Asleep, wouldn't wake", rightsChecked: false, reofferAt: new Date(now.getTime() - 5 * 60000) } });
          break outer;
        }
      }
    }
    // Nothing in the current pass yet: turn this morning's last signed dose into a refusal instead.
    if (!(await db.administration.count({ where: { reofferAt: { not: null } } }))) {
      const last = await db.administration.findFirst({ where: { residentId: jaylen.id, status: "GIVEN", scheduledFor: { gte: startOfDay(now) }, order: { requiredVitals: "" } }, orderBy: { scheduledFor: "desc" } });
      if (last) await db.administration.update({ where: { id: last.id }, data: { status: "REFUSED", reason: "Asleep, wouldn't wake", rightsChecked: false, observed: false, reofferAt: new Date(now.getTime() - 5 * 60000) } });
    }
  }

  // ---------- Notes, incidents ----------
  await db.shiftNote.create({ data: { userId: dana.id, residentId: maria.id, priority: "HIGH", body: "Mari's quetiapine went up to 200 mg tonight. Watch for dizziness when she stands; she should sit on the bed edge before getting up overnight.", createdAt: daysAgo(1, 2) } });
  await db.shiftNote.create({ data: { userId: tasha.id, residentId: jaylen.id, body: "Jaylen's injection is due this week. Clinic appointment booked Thursday 10:30; van is reserved.", createdAt: daysAgo(0, 6) } });
  await db.shiftNote.create({ data: { userId: marcus.id, residentId: trevor.id, body: "Trevor says no bowel movement since yesterday morning. Encouraged fluids and a walk. Please check again tonight (clozapine).", priority: "HIGH", createdAt: daysAgo(0, 4) } });
  await db.shiftNote.create({ data: { userId: marcus.id, body: "Pharmacy delivery due tomorrow AM. Maria's levothyroxine and Trevor's docusate are low.", createdAt: daysAgo(0, 3) } });

  const sert = byName("Sertraline", derek.id);
  await db.incident.create({
    data: { residentId: derek.id, type: "MED_ERROR", errorType: "OMISSION", orderId: sert.id, occurredAt: daysAgo(3, 2), location: "Med room", description: "Morning sertraline was not offered. Resident was at an early court appointment and the dose was not given when he returned.", injury: "None", actionsTaken: "Dose offered at 1:15 PM after prescriber approval. Staff reminded to check the pass board after outings.", witnessed: false, prescriberNotified: daysAgo(3, 1), prescriberResponse: "Give now, resume normal schedule tomorrow. No further action.", userId: marcus.id, status: "CLOSED", closedAt: daysAgo(2), closedById: dana.id, followUp: "Added outing reminder to handoff notes." },
  });
  await db.incident.create({
    data: { residentId: trevor.id, type: "BEHAVIOR", occurredAt: daysAgo(7, 5), location: "Living room", description: "Became agitated over TV remote, yelling and slamming doors. No physical contact.", injury: "None", actionsTaken: "Verbal de-escalation for 15 minutes, other residents moved to patio. PRN olanzapine given per order after de-escalation. Calm within 45 minutes.", witnessed: true, familyNotified: daysAgo(7, 4), userId: marcus.id, followUp: "" },
  });
  await db.incident.create({
    data: { residentId: peggy.id, type: "FALL", occurredAt: daysAgo(2), location: "Hallway outside room 201", description: "Found sitting on the floor at 2:10 AM, said she was looking for her husband. Unwitnessed.", injury: "Small bruise on right hip", actionsTaken: "Vitals normal. Assisted up with 2 staff. Neuro checks started.", witnessed: false, familyNotified: daysAgo(2), userId: priya.id, followUp: "" },
  });

  // ---------- Assessments / care plans (Saguaro: ADL-heavy; BHRF: lighter) ----------
  const scoreSets: [{ id: string }, Record<string, number>][] = [
    [harold, { BATHING: 1, DRESSING: 1, GROOMING: 1, TOILETING: 0, CONTINENCE: 0, MOBILITY: 1, EATING: 0, COGNITION: 1, BEHAVIOR: 0, FALL_RISK: 2, SKIN: 1, SLEEP: 1 }],
    [edith, { BATHING: 2, DRESSING: 1, GROOMING: 1, TOILETING: 1, CONTINENCE: 1, MOBILITY: 2, EATING: 0, COGNITION: 0, BEHAVIOR: 0, FALL_RISK: 1, SKIN: 2, SLEEP: 0 }],
    [peggy, { BATHING: 2, DRESSING: 2, GROOMING: 2, TOILETING: 2, CONTINENCE: 2, MOBILITY: 1, EATING: 1, COGNITION: 3, BEHAVIOR: 2, FALL_RISK: 2, SKIN: 1, SLEEP: 3 }],
    [jaylen, { BATHING: 1, DRESSING: 0, GROOMING: 1, TOILETING: 0, CONTINENCE: 0, MOBILITY: 0, EATING: 0, COGNITION: 1, BEHAVIOR: 2, FALL_RISK: 0, SKIN: 0, SLEEP: 1 }],
    [maria, { BATHING: 0, DRESSING: 0, GROOMING: 1, TOILETING: 0, CONTINENCE: 0, MOBILITY: 0, EATING: 0, COGNITION: 0, BEHAVIOR: 1, FALL_RISK: 1, SKIN: 0, SLEEP: 2 }],
    [trevor, { BATHING: 1, DRESSING: 1, GROOMING: 1, TOILETING: 0, CONTINENCE: 0, MOBILITY: 0, EATING: 1, COGNITION: 1, BEHAVIOR: 2, FALL_RISK: 1, SKIN: 0, SLEEP: 1 }],
    [derek, { BATHING: 0, DRESSING: 0, GROOMING: 0, TOILETING: 0, CONTINENCE: 0, MOBILITY: 0, EATING: 0, COGNITION: 0, BEHAVIOR: 1, FALL_RISK: 0, SKIN: 0, SLEEP: 1 }],
  ];
  for (const [r, scores] of scoreSets) {
    const total = Object.values(scores).reduce((a, b) => a + b, 0);
    const level = careLevelFor(total);
    await db.assessment.create({ data: { residentId: r.id, type: "ADMISSION", answers: JSON.stringify(scores), totalScore: total, careLevel: level, userId: dana.id, createdAt: daysAgo(60) } });
    await db.resident.update({ where: { id: r.id }, data: { careLevel: level } });
    for (const item of planFromScores(scores)) await db.carePlanItem.create({ data: { ...item, residentId: r.id, createdAt: daysAgo(60) } });
  }
  const { shift, shiftDate } = currentShiftWindow(now);
  const some = await db.carePlanItem.findMany({ where: { residentId: { in: [harold.id, jaylen.id] } } });
  for (const it of some.filter((x) => x.shifts.split(",").includes(shift)).slice(0, 3))
    await db.adlEntry.create({ data: { itemId: it.id, residentId: it.residentId, shift, shiftDate, status: "DONE", assist: "SETUP", userId: tasha.id } });

  // ---------- Vitals ----------
  const weights: [{ id: string }, number][] = [[jaylen, 182], [maria, 151], [derek, 176], [aaliyah, 139], [trevor, 231], [sofia, 128], [elijah, 190], [renee, 165], [cody, 158], [harold, 176], [edith, 152], [peggy, 128]];
  for (const [r, w] of weights) {
    for (let d = 28; d >= 1; d -= 7) {
      const gain = r.id === trevor.id ? (28 - d) * 0.15 : 0; // weight creep on clozapine
      await db.vitalSign.create({ data: { residentId: r.id, userId: dana.id, takenAt: daysAgo(d), bpSys: 110 + ((d * 7) % 22), bpDia: 70 + ((d * 3) % 12), pulse: 66 + ((d * 5) % 18), temp: Math.round((97.7 + (d % 4) * 0.2) * 10) / 10, spo2: 96 + (d % 3), resp: 16, weight: Math.round((w + gain + ((d % 5) - 2) * 0.4) * 10) / 10, note: "Weekly vitals" } });
    }
  }


  // ---------- Documents (tiny placeholder PDFs; demo data only) ----------
  const pdf = (text: string) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${text.length + 40}>>stream\nBT /F1 18 Tf 72 700 Td (${text}) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF`);
  const doc = (who: { residentId?: string; staffId?: string }, title: string, category: string, signedDaysAgo: number, expiresInDays: number | null = null) => {
    const data = pdf(`DEMO ONLY - ${title}`);
    return db.document.create({ data: { ...who, title, category, fileName: `${title.toLowerCase().replace(/\W+/g, "-")}.pdf`, mimeType: "application/pdf", size: data.length, data, signedOn: daysAgo(signedDaysAgo), expiresAt: expiresInDays === null ? null : daysAgo(-expiresInDays), uploadedById: dana.id, uploadedAt: daysAgo(signedDaysAgo) } });
  };
  for (const r of [jaylen, maria, derek, aaliyah, trevor, sofia]) {
    await doc({ residentId: r.id }, "General consent to treatment", "CONSENT", 40, r.id === maria.id ? 9 : 325);
    await doc({ residentId: r.id }, "Residency agreement", "AGREEMENT", 40);
    if (r.id !== derek.id) await doc({ residentId: r.id }, "AHCCCS insurance card", "INSURANCE", 40);
    if (r.id !== sofia.id) await doc({ residentId: r.id }, "State ID", "ID", 40);
  }
  await doc({ residentId: trevor.id }, "Guardianship letters", "MEDICAL", 290);
  await doc({ residentId: derek.id }, "Buprenorphine prescription", "PRESCRIPTION", 23);
  await doc({ staffId: tasha.id }, "CPR and first aid card", "CERTIFICATE", 700, 21);
  await doc({ staffId: tasha.id }, "Fingerprint clearance card", "CERTIFICATE", 400, 1800);
  await doc({ staffId: marcus.id }, "TB test result", "MEDICAL", 340, 25);

  // ---------- Messages ----------
  const thread = await db.messageThread.create({ data: { subject: "Trevor's clozapine blood draw", residentId: trevor.id, lastAt: daysAgo(0, 2), createdAt: daysAgo(0, 5) } });
  await db.threadMember.createMany({ data: [{ threadId: thread.id, userId: dana.id, lastReadAt: daysAgo(0, 2) }, { threadId: thread.id, userId: tasha.id, lastReadAt: daysAgo(0, 4) }, { threadId: thread.id, userId: marcus.id, lastReadAt: daysAgo(0, 4) }] });
  await db.message.createMany({ data: [
    { threadId: thread.id, fromId: dana.id, body: "Lab called: Trevor's ANC draw moved to Dec 18 at 9 AM. Please keep him fasting after midnight and give his morning meds after the draw.", createdAt: daysAgo(0, 5) },
    { threadId: thread.id, fromId: marcus.id, body: "Got it. I'll put it on the calendar and tell night staff.", createdAt: daysAgo(0, 4) },
    { threadId: thread.id, fromId: dana.id, body: "Thanks. Tasha, can you confirm the van is free that morning?", createdAt: daysAgo(0, 2) },
  ] });
  const t2 = await db.messageThread.create({ data: { subject: "Pharmacy delivery", lastAt: daysAgo(1), createdAt: daysAgo(1) } });
  await db.threadMember.createMany({ data: [{ threadId: t2.id, userId: tasha.id, lastReadAt: daysAgo(1) }, { threadId: t2.id, userId: dana.id, lastReadAt: daysAgo(1) }] });
  await db.message.create({ data: { threadId: t2.id, fromId: tasha.id, body: "Sonoran is delivering tomorrow between 9 and 11. Maria's levothyroxine and Trevor's docusate are on it.", createdAt: daysAgo(1) } });

  // ---------- Calendar ----------
  const at = (dayOffset: number, h: number, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d; };
  const ev = (data: { residentId?: string; kind: string; title: string; startsAt: Date; endsAt?: Date; location?: string; transport?: string; notes?: string }) => db.calendarEvent.create({ data: { homeId: willow.id, createdById: tasha.id, ...data } });
  await ev({ residentId: maria.id, kind: "APPOINTMENT", title: "Psychiatry follow-up", startsAt: at(0, 15, 30), endsAt: at(0, 16, 30), location: "Dr. Patel's office", transport: "Van, Marcus drives", notes: "Bring her med list and the quetiapine change." });
  await ev({ residentId: jaylen.id, kind: "APPOINTMENT", title: "Paliperidone injection", startsAt: at(2, 10, 30), location: "Community clinic", transport: "Van reserved" });
  await ev({ residentId: trevor.id, kind: "APPOINTMENT", title: "Clozapine blood draw (ANC)", startsAt: at(10, 9), location: "Sonora Quest lab", notes: "Fasting after midnight. Morning meds after the draw." });
  for (let d = -3; d <= 7; d++) {
    await ev({ kind: "GROUP", title: "Coping skills group", startsAt: at(d, 10), endsAt: at(d, 11), location: "Living room" });
    if (d % 2 === 0) await ev({ kind: "ACTIVITY", title: "Walk to the park", startsAt: at(d, 18), endsAt: at(d, 19) });
  }
  await ev({ kind: "OUTING", title: "Grocery trip", startsAt: at(3, 13), endsAt: at(3, 15), transport: "Van, Kim drives" });

  // ---------- Staff schedule ----------
  const addShift = (userId: string, dayOffset: number, h: number, hours: number, note = "") => db.staffShift.create({ data: { homeId: willow.id, userId, startsAt: at(dayOffset, h), endsAt: new Date(at(dayOffset, h).getTime() + hours * 3600000), note, createdById: dana.id } });
  for (let d = -3; d <= 7; d++) {
    await addShift(d % 2 === 0 ? tasha.id : kim.id, d, 7, 12);
    await addShift(d % 2 === 0 ? marcus.id : newbie.id, d, 19, 12);
  }

  // ---------- Forms ----------
  const fridge = await db.formTemplate.create({ data: { name: "Med fridge temperature log", appliesTo: "HOUSE", description: "Every morning. Safe range is 36 to 46 °F.", createdById: dana.id, fields: JSON.stringify([
    { id: "temp", label: "Fridge temperature (°F)", type: "number", required: true },
    { id: "range", label: "Is it between 36 and 46 °F?", type: "yesno", required: true },
    { id: "action", label: "If not, what did you do?", type: "long" },
    { id: "sig", label: "Signature", type: "signature", required: true },
  ]) } });
  const room = await db.formTemplate.create({ data: { name: "Weekly room check", appliesTo: "RESIDENT", description: "Sundays, with the resident present.", createdById: dana.id, fields: JSON.stringify([
    { id: "found", label: "Anything found?", type: "check", options: ["Nothing", "Loose pills", "Medication not on their list", "Sharps", "Lighter or matches", "Food going bad"] },
    { id: "clean", label: "Room is clean and safe", type: "yesno", required: true },
    { id: "notes", label: "Notes", type: "long" },
    { id: "sig", label: "Signature", type: "signature", required: true },
  ]) } });
  await db.formTemplate.create({ data: { name: "Fire drill", appliesTo: "HOUSE", description: "Once a month, at a different time of day each time.", createdById: dana.id, fields: JSON.stringify([
    { id: "time", label: "Time the alarm started", type: "time", required: true },
    { id: "secs", label: "Seconds until everyone was out", type: "number", required: true },
    { id: "who", label: "Residents who needed help", type: "text" },
    { id: "issues", label: "Problems to fix", type: "long" },
    { id: "sig", label: "Signature", type: "signature", required: true },
  ]) } });
  for (let d = 6; d >= 1; d--) await db.formSubmission.create({ data: { templateId: fridge.id, homeId: willow.id, data: JSON.stringify({ temp: String(38 + (d % 4)), range: "yes", action: "", sig: "Tasha Greene" }), submittedById: tasha.id, submittedAt: daysAgo(d, -1) } });
  for (const r of [jaylen, trevor, aaliyah]) await db.formSubmission.create({ data: { templateId: room.id, homeId: willow.id, residentId: r.id, data: JSON.stringify({ found: r.id === jaylen.id ? ["Food going bad"] : ["Nothing"], clean: "yes", notes: r.id === jaylen.id ? "Old takeout thrown out with him." : "", sig: "Marcus Bell" }), submittedById: marcus.id, submittedAt: daysAgo(2) } });

  await db.auditLog.create({ data: { userId: admin.id, action: "SEED", entity: "System", details: JSON.stringify({ note: "Demo data loaded" }) } });
  console.log(`Seeded 3 homes, ${weights.length} residents, ${created.length} orders.`);
}

main().finally(() => db.$disconnect());
