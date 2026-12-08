// Med pass scheduling rules. All times are facility wall-clock times
// (the server runs in FACILITY_TZ, see instrumentation.ts).

/** Minutes before/after a scheduled time during which a dose counts as on time. */
export const PASS_WINDOW_MIN = 60;

export type SlotState = "UPCOMING" | "DUE" | "LATE" | "GIVEN" | "REFUSED" | "HELD" | "AWAY" | "UNAVAILABLE" | "ON_HOLD";

export const STATUS_LABELS: Record<string, string> = {
  UPCOMING: "Upcoming",
  DUE: "Due now",
  LATE: "Late",
  GIVEN: "Given",
  REFUSED: "Refused",
  HELD: "Held",
  AWAY: "Resident away",
  UNAVAILABLE: "Med unavailable",
  ON_HOLD: "Order on hold",
};

/** Codes used on the printed MAR grid. */
export const MAR_CODES: Record<string, string> = {
  GIVEN: "",
  REFUSED: "R",
  HELD: "H",
  AWAY: "A",
  UNAVAILABLE: "U",
};

export const SHIFTS = [
  // Parts of the day for routine care tasks. Not staff shifts: anyone can chart any time.
  { key: "day", label: "Morning (7a–3p)", start: 7, end: 15 },
  { key: "evening", label: "Evening (3p–11p)", start: 15, end: 23 },
  { key: "night", label: "Overnight (11p–7a)", start: 23, end: 7 },
] as const;

export function currentShift(now = new Date()) {
  const h = now.getHours();
  return SHIFTS.find((s) => (s.start < s.end ? h >= s.start && h < s.end : h >= s.start || h < s.end))!;
}

export function parseTimes(times: string): string[] {
  return times
    .split(",")
    .map((t) => t.trim())
    .filter((t) => /^\d{1,2}:\d{2}$/.test(t))
    .map((t) => t.padStart(5, "0"))
    .sort();
}

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function atTime(day: Date, hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const x = startOfDay(day);
  x.setHours(h, m, 0, 0);
  return x;
}

type OrderLike = { type: string; times: string; startDate: Date; endDate: Date | null; status: string };

/** Scheduled dose times for an order on a given day, honoring start/stop dates. */
export function slotsForDay(order: OrderLike, day: Date): Date[] {
  if (order.type !== "SCHEDULED") return [];
  return parseTimes(order.times)
    .map((t) => atTime(day, t))
    .filter((s) => s >= startOfDay(order.startDate) && (!order.endDate || s <= order.endDate));
}

export function slotState(
  slot: Date,
  admin: { status: string } | undefined,
  orderStatus: string,
  now = new Date(),
): SlotState {
  if (admin) return admin.status as SlotState;
  if (orderStatus === "ON_HOLD") return "ON_HOLD";
  const diffMin = (now.getTime() - slot.getTime()) / 60000;
  if (diffMin < -PASS_WINDOW_MIN) return "UPCOMING";
  if (diffMin <= PASS_WINDOW_MIN) return "DUE";
  return "LATE";
}

export function isLate(slot: Date, at = new Date()) {
  return at.getTime() - slot.getTime() > PASS_WINDOW_MIN * 60000;
}

/** Whether a PRN may be given now, and why not. */
export function prnEligibility(
  order: { prnMinHours: number | null; prnMaxPerDay: number | null },
  givenTimes: Date[],
  now = new Date(),
): { ok: boolean; reason?: string; nextAt?: Date } {
  const sorted = [...givenTimes].sort((a, b) => b.getTime() - a.getTime());
  if (order.prnMaxPerDay != null) {
    const last24 = sorted.filter((t) => now.getTime() - t.getTime() < 24 * 3600000);
    if (last24.length >= order.prnMaxPerDay) {
      const oldest = last24[last24.length - 1];
      return {
        ok: false,
        reason: `Max ${order.prnMaxPerDay} doses in 24 hours reached`,
        nextAt: new Date(oldest.getTime() + 24 * 3600000),
      };
    }
  }
  if (order.prnMinHours != null && sorted[0]) {
    const nextAt = new Date(sorted[0].getTime() + order.prnMinHours * 3600000);
    if (nextAt > now) return { ok: false, reason: `Every ${order.prnMinHours}h minimum`, nextAt };
  }
  return { ok: true };
}

export function fmtTime(d: Date) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function fmtDate(d: Date) {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function fmtDateTime(d: Date) {
  return `${fmtDate(d)} ${fmtTime(d)}`;
}

export function hhmmLabel(hhmm: string) {
  return fmtTime(atTime(new Date(), hhmm));
}

export function age(dob: Date, now = new Date()) {
  let a = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) a--;
  return a;
}

export type Vitals = {
  bpSys?: number;
  bpDia?: number;
  pulse?: number;
  bg?: number;
  pain?: number;
  temp?: number;
  spo2?: number;
};

export const VITAL_LABELS: Record<string, string> = {
  BP: "Blood pressure",
  PULSE: "Pulse",
  BG: "Blood sugar",
  PAIN: "Pain (0-10)",
  TEMP: "Temperature",
  SPO2: "Oxygen (SpO2)",
};

export function vitalsSummary(json: string | null) {
  if (!json) return "";
  const v = JSON.parse(json) as Vitals;
  const parts: string[] = [];
  if (v.bpSys) parts.push(`BP ${v.bpSys}/${v.bpDia ?? "?"}`);
  if (v.pulse) parts.push(`P ${v.pulse}`);
  if (v.bg) parts.push(`BG ${v.bg}`);
  if (v.pain != null) parts.push(`Pain ${v.pain}`);
  if (v.temp) parts.push(`T ${v.temp}`);
  if (v.spo2) parts.push(`SpO2 ${v.spo2}%`);
  return parts.join(", ");
}

/** Hold parameters that the entered vitals trip. */
export function holdTriggers(
  order: { holdPulseBelow: number | null; holdSbpBelow: number | null; holdBgBelow: number | null },
  v: Vitals,
) {
  const hits: string[] = [];
  if (order.holdPulseBelow != null && v.pulse != null && v.pulse < order.holdPulseBelow)
    hits.push(`Pulse ${v.pulse} is below ${order.holdPulseBelow}`);
  if (order.holdSbpBelow != null && v.bpSys != null && v.bpSys < order.holdSbpBelow)
    hits.push(`Systolic BP ${v.bpSys} is below ${order.holdSbpBelow}`);
  if (order.holdBgBelow != null && v.bg != null && v.bg < order.holdBgBelow)
    hits.push(`Blood sugar ${v.bg} is below ${order.holdBgBelow}`);
  return hits;
}

/** The current shift and the calendar day it started on (night shift after midnight belongs to the previous day). */
export function currentShiftWindow(now = new Date()) {
  const shift = currentShift(now);
  let day = startOfDay(now);
  if (shift.key === "night" && now.getHours() < shift.end) day = addDays(day, -1);
  return { shift: shift.key as string, label: shift.label, shiftDate: day };
}

/** Scheduled dose times that fall inside a window (home passes: what to send, what to mark Away). */
export function dosesBetween(order: OrderLike, from: Date, to: Date) {
  const out: Date[] = [];
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) for (const s of slotsForDay(order, d)) if (s >= from && s < to) out.push(s);
  return out;
}
