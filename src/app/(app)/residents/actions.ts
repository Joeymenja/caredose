"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { assertResidentAccess, getActiveHome, homesFor } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { parseTimes } from "@/lib/schedule";
import type { FormState } from "@/components/action-form";

const str = (max = 200) => z.string().trim().max(max);
const optNum = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().finite().nonnegative().nullable());

const ResidentSchema = z.object({
  firstName: str(80).min(1, "First name is required"),
  lastName: str(80).min(1, "Last name is required"),
  preferredName: str(80).optional(),
  dob: z.string().min(1, "Date of birth is required"),
  sex: str(10).optional(),
  room: str(20).min(1, "Room is required"),
  wing: str(80).min(1, "Wing is required"),
  allergies: str(500).min(1, "Allergies are required (enter NKDA if none)"),
  diagnoses: str(1000).optional(),
  codeStatus: str(80),
  physician: str(120).optional(),
  physicianPhone: str(40).optional(),
  pharmacy: str(120).optional(),
  emergencyContact: str(300).optional(),
  dietNotes: str(500).optional(),
  passNotes: str(500).optional(),
  legalStatus: str(80).default("Voluntary"),
  guardian: str(300).optional(),
  psychiatrist: str(120).optional(),
  selfAdminLevel: z.enum(["ASSIST", "INDEPENDENT"]).default("ASSIST"),
  homeId: str(40).optional(),
});

const COLORS = ["#2f7358", "#b65d37", "#5b6fa8", "#8a5a9e", "#3f7f8c", "#a3772c", "#6b7d3a", "#9c4f5f"];

function errMsg(e: unknown) {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Invalid input";
  return e instanceof Error ? e.message : "Something went wrong";
}

export async function saveResident(_: FormState, form: FormData): Promise<FormState> {
  let id = String(form.get("id") ?? "");
  try {
    const user = await assertUser("manageResidents");
    const d = ResidentSchema.parse(Object.fromEntries(form));
    const homes = await homesFor(user);
    const homeId = d.homeId && homes.some((h) => h.id === d.homeId) ? d.homeId : (await getActiveHome(user))?.id;
    if (!homeId) return { error: "Choose which home this resident lives in" };
    const data = { ...d, homeId, guardian: d.guardian ?? "", psychiatrist: d.psychiatrist ?? "", preferredName: d.preferredName || null, dob: new Date(d.dob + "T12:00:00") };
    if (id) {
      await assertResidentAccess(user, id);
      const before = await db.resident.findUniqueOrThrow({ where: { id } });
      await db.resident.update({ where: { id }, data });
      await audit(user.id, "RESIDENT_UPDATED", "Resident", id, { before, after: data });
    } else {
      const r = await db.resident.create({ data: { ...data, avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)] } });
      id = r.id;
      await audit(user.id, "RESIDENT_ADMITTED", "Resident", id, data);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/residents/${id}`);
}

export async function setResidentStatus(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("manageResidents");
    const id = String(form.get("id"));
    await assertResidentAccess(user, id);
    const status = z.enum(["ACTIVE", "AWAY", "DISCHARGED"]).parse(form.get("status"));
    const reason = String(form.get("reason") ?? "").trim();
    if (status !== "ACTIVE" && !reason) return { error: "A reason is required" };
    await db.$transaction(async (tx) => {
      await tx.resident.update({
        where: { id },
        data: {
          status,
          awayReason: status === "AWAY" ? reason : null,
          dischargedAt: status === "DISCHARGED" ? new Date() : null,
        },
      });
      if (status === "DISCHARGED") {
        await tx.medOrder.updateMany({
          where: { residentId: id, status: { not: "DISCONTINUED" } },
          data: { status: "DISCONTINUED", statusReason: "Resident discharged", endDate: new Date(), changedAt: new Date(), changeSummary: "Stopped: resident discharged" },
        });
      }
      await audit(user.id, `RESIDENT_${status}`, "Resident", id, { reason }, tx);
    });
    revalidatePath("/", "layout");
    return { message: "Status updated" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

const OrderSchema = z
  .object({
    category: z.enum(["MED", "TREATMENT"]).default("MED"),
    drugName: str(120).min(1, "Drug or treatment name is required"),
    strength: str(60).min(1, "Strength is required"),
    form: str(30),
    route: str(30),
    doseText: str(60).min(1, "Dose is required"),
    doseUnits: z.coerce.number().nonnegative(),
    type: z.enum(["SCHEDULED", "PRN", "INJECTION"]),
    injectionDays: optNum,
    psychotropic: z.preprocess((v) => v === "on", z.boolean()),
    highAlert: str(20).optional(),
    times: str(200).optional(),
    frequencyText: str(120).min(1, "Frequency is required"),
    prnMinHours: optNum,
    prnMaxPerDay: optNum,
    prnFollowUpMins: z.coerce.number().int().min(15).max(480).default(60),
    indication: str(200).min(1, "Indication is required"),
    instructions: str(500).optional(),
    appearance: str(120).optional(),
    ndc: str(20).optional(),
    rxcui: str(20).optional(),
    holdPulseBelow: optNum,
    holdSbpBelow: optNum,
    holdBgBelow: optNum,
    controlled: z.preprocess((v) => v === "on", z.boolean()),
    schedule: str(5).optional(),
    prescriber: str(120).min(1, "Prescriber is required"),
    startDate: z.string().min(1),
    endDate: z.string().optional(),
    quantityOnHand: z.coerce.number().nonnegative().default(0),
    refillThreshold: z.coerce.number().nonnegative().default(7),
  })
  .superRefine((o, ctx) => {
    if (o.type === "SCHEDULED" && parseTimes(o.times ?? "").length === 0)
      ctx.addIssue({ code: "custom", message: "Add at least one administration time (e.g. 08:00, 20:00)" });
    if (o.controlled && !o.schedule) ctx.addIssue({ code: "custom", message: "Choose the controlled substance schedule" });
    if (o.type === "INJECTION" && !o.injectionDays) ctx.addIssue({ code: "custom", message: "Enter how many days between injections" });
  });

export async function saveOrder(_: FormState, form: FormData): Promise<FormState> {
  const residentId = String(form.get("residentId"));
  try {
    const user = await assertUser("manageOrders");
    await assertResidentAccess(user, residentId);
    const replaceId = String(form.get("replaceId") ?? "") || null;
    const raw = Object.fromEntries(form);
    const o = OrderSchema.parse(raw);
    const vitals = form.getAll("requiredVitals").map(String).join(",");
    const data = {
      ...o,
      residentId,
      times: o.type === "SCHEDULED" ? parseTimes(o.times ?? "").join(",") : "",
      prnMinHours: o.type === "PRN" ? o.prnMinHours : null,
      prnMaxPerDay: o.type === "PRN" && o.prnMaxPerDay != null ? Math.round(o.prnMaxPerDay) : null,
      holdPulseBelow: o.holdPulseBelow == null ? null : Math.round(o.holdPulseBelow),
      holdSbpBelow: o.holdSbpBelow == null ? null : Math.round(o.holdSbpBelow),
      holdBgBelow: o.holdBgBelow == null ? null : Math.round(o.holdBgBelow),
      requiredVitals: vitals,
      instructions: o.instructions ?? "",
      appearance: o.appearance ?? "",
      ndc: o.ndc ? o.ndc.replace(/[^0-9]/g, "") || null : null,
      rxcui: o.rxcui || null,
      schedule: o.controlled ? o.schedule || null : null,
      startDate: new Date(o.startDate + "T00:00:00"),
      endDate: o.endDate ? new Date(o.endDate + "T23:59:59") : null,
      injectionDays: o.type === "INJECTION" && o.injectionDays ? Math.round(o.injectionDays) : null,
      highAlert: o.highAlert || null,
      doseUnits: o.type === "INJECTION" ? 0 : o.doseUnits,
      createdById: user.id,
      changedAt: new Date(),
      changeSummary: `New order: ${o.drugName} ${o.strength}, ${o.doseText} ${o.frequencyText.toLowerCase()} (${o.prescriber})`,
    };

    await db.$transaction(async (tx) => {
      if (replaceId) {
        // Changing an order = discontinue the old one and start a new one, so the MAR keeps both.
        const old = await tx.medOrder.findUniqueOrThrow({ where: { id: replaceId } });
        await tx.medOrder.update({
          where: { id: replaceId },
          data: { status: "DISCONTINUED", statusReason: "Order changed", endDate: new Date() },
        });
        const created = await tx.medOrder.create({ data: { ...data, quantityOnHand: old.quantityOnHand, startDate: new Date(), changeSummary: describeChange(old, data) } });
        await tx.inventoryEvent.create({
          data: { orderId: created.id, type: "ADJUSTED", quantity: old.quantityOnHand, balanceAfter: old.quantityOnHand, userId: user.id, note: "Stock carried over from previous order" },
        });
        await audit(user.id, "ORDER_CHANGED", "MedOrder", created.id, { replaced: replaceId, before: old, after: data }, tx);
      } else {
        const created = await tx.medOrder.create({ data });
        if (data.quantityOnHand > 0)
          await tx.inventoryEvent.create({
            data: { orderId: created.id, type: "RECEIVED", quantity: data.quantityOnHand, balanceAfter: data.quantityOnHand, userId: user.id, note: "Initial stock" },
          });
        await audit(user.id, "ORDER_CREATED", "MedOrder", created.id, data, tx);
      }
    });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/residents/${residentId}`);
}

export async function setOrderStatus(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("manageOrders");
    const id = String(form.get("id"));
    const status = z.enum(["ACTIVE", "ON_HOLD", "DISCONTINUED"]).parse(form.get("status"));
    const reason = String(form.get("reason") ?? "").trim();
    if (status !== "ACTIVE" && !reason) return { error: "A reason is required" };
    const order = await db.medOrder.findUniqueOrThrow({ where: { id } });
    await assertResidentAccess(user, order.residentId);
    if (order.status === "DISCONTINUED") return { error: "Discontinued orders can't be changed. Write a new order." };
    const summary = status === "ON_HOLD" ? `On hold: ${reason}` : status === "DISCONTINUED" ? `Stopped: ${reason}` : "Hold lifted, give as ordered again";
    await db.medOrder.update({
      where: { id },
      data: { status, statusReason: reason || null, endDate: status === "DISCONTINUED" ? new Date() : order.endDate, changedAt: new Date(), changeSummary: summary },
    });
    await audit(user.id, `ORDER_${status}`, "MedOrder", id, { reason, from: order.status });
    revalidatePath("/", "layout");
    return { message: "Order updated" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function setResidentPhoto(id: string, dataUrl: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertUser("manageResidents");
    await assertResidentAccess(user, id);
    if (dataUrl && (!dataUrl.startsWith("data:image/jpeg;base64,") || dataUrl.length > 200_000))
      return { ok: false, error: "That image couldn't be used. Try a different photo." };
    await db.resident.update({ where: { id }, data: { photo: dataUrl } });
    await audit(user.id, dataUrl ? "RESIDENT_PHOTO_SET" : "RESIDENT_PHOTO_REMOVED", "Resident", id);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

const int = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().nonnegative().optional());
const dec = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().nonnegative().optional());

export async function recordVitals(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("administer");
    const residentId = String(form.get("residentId"));
    await assertResidentAccess(user, residentId);
    const v = z
      .object({ bpSys: int, bpDia: int, pulse: int, temp: dec, resp: int, spo2: int, bg: int, pain: int, weight: dec, note: z.string().trim().max(500).optional() })
      .parse(Object.fromEntries(form));
    const { note, ...nums } = v;
    if (Object.values(nums).every((x) => x === undefined)) return { error: "Enter at least one measurement" };
    if ((v.bpSys == null) !== (v.bpDia == null)) return { error: "Enter both numbers for blood pressure" };
    if (v.pain != null && v.pain > 10) return { error: "Pain is scored 0 to 10" };
    const row = await db.vitalSign.create({ data: { ...nums, note: note || null, residentId, userId: user.id } });
    await audit(user.id, "VITALS_RECORDED", "VitalSign", row.id, v);
    revalidatePath(`/residents/${residentId}/vitals`);
    return { message: "Vitals saved" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}



function describeChange(a: Record<string, unknown>, b: Record<string, unknown>) {
  const fields: [string, string][] = [["strength", "strength"], ["doseText", "dose"], ["times", "times"], ["frequencyText", "how often"], ["route", "route"], ["instructions", "instructions"], ["holdSbpBelow", "BP hold"], ["holdPulseBelow", "pulse hold"], ["holdBgBelow", "sugar hold"], ["prnMaxPerDay", "max per day"], ["prnMinHours", "hours apart"]];
  const diffs = fields.filter(([k]) => String(a[k] ?? "") !== String(b[k] ?? "")).map(([k, label]) => `${label} ${a[k] || "none"} → ${b[k] || "none"}`);
  const who = b.prescriber ? ` (${b.prescriber})` : "";
  if (String(a.drugName) !== String(b.drugName)) return `Replaced ${a.drugName} with ${b.drugName} ${b.strength}${who}`;
  return diffs.length ? `Changed: ${diffs.slice(0, 3).join("; ")}${who}` : `Order rewritten, no dose or time change${who}`;
}
