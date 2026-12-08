/**
 * How long records must be kept. Arizona A.R.S. 12-2297: adult records at least 6 years after
 * the last date the person received care; for someone who was a minor, at least 3 years after
 * they turn 18 or 6 years after last care, whichever is later. CareDose never deletes resident
 * records itself: this only says when the facility MAY destroy them under its own policy.
 */
export const RETENTION_YEARS = 6;

const addYears = (d: Date, n: number) => { const x = new Date(d); x.setFullYear(x.getFullYear() + n); return x; };

export function retainUntil(r: { dob: Date; dischargedAt: Date | null; status: string }, lastCare: Date | null) {
  if (r.status !== "DISCHARGED") return null; // still in care: keep
  const last = lastCare && r.dischargedAt ? (lastCare > r.dischargedAt ? lastCare : r.dischargedAt) : (lastCare ?? r.dischargedAt);
  if (!last) return null;
  const adult = addYears(last, RETENTION_YEARS);
  const minorRule = addYears(r.dob, 18 + 3);
  return minorRule > adult ? minorRule : adult;
}
