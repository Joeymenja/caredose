export const EVENT_KINDS: Record<string, string> = { APPOINTMENT: "Appointment", ACTIVITY: "Activity", GROUP: "Group", OUTING: "Outing", OTHER: "Other" };
export const EVENT_TONE: Record<string, "sky" | "brand" | "violet" | "clay" | "slate"> = { APPOINTMENT: "sky", ACTIVITY: "brand", GROUP: "violet", OUTING: "clay", OTHER: "slate" };

/** yyyy-mm-dd in local time, for date inputs and URLs. */
export function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Monday of the week containing d. */
export function weekStart(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
