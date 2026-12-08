// Care needs assessment. Each domain is scored 0-3; the total sets the care level,
// and every domain above 0 becomes a line on the care (service) plan.

export type Domain = {
  key: string;
  label: string;
  levels: [string, string, string, string]; // what each score means
  need: string;
  interventions: [string, string, string]; // for scores 1, 2, 3
  frequency: "EVERY_SHIFT" | "DAILY" | "WEEKLY" | "AS_NEEDED";
  shifts: string; // which shifts chart it
};

export const DOMAINS: Domain[] = [
  { key: "BATHING", label: "Bathing", levels: ["Independent", "Needs reminders / setup", "Needs hands-on help from 1 staff", "Fully dependent"], need: "Needs help with bathing", interventions: ["Remind and set up supplies for shower; check water temperature", "Assist with shower 2x weekly and as needed; staff stays present", "Full shower or bed bath by staff 2x weekly; 2 staff if needed"], frequency: "WEEKLY", shifts: "day" },
  { key: "DRESSING", label: "Dressing", levels: ["Independent", "Needs cueing / clothes laid out", "Needs help with some items", "Dressed by staff"], need: "Needs help dressing", interventions: ["Lay out clothes and give verbal cues", "Assist with buttons, shoes, socks and compression stockings", "Staff dresses resident fully"], frequency: "DAILY", shifts: "day,evening" },
  { key: "GROOMING", label: "Grooming / oral care", levels: ["Independent", "Needs reminders", "Needs some help", "Done by staff"], need: "Needs help with grooming and oral care", interventions: ["Remind to brush teeth, comb hair, shave", "Assist with oral care, shaving and hair", "Staff provides oral care, shaving, hair and nail care"], frequency: "DAILY", shifts: "day,evening" },
  { key: "TOILETING", label: "Toileting", levels: ["Independent", "Needs reminders / scheduled toileting", "Needs help with clothing / hygiene", "Fully dependent"], need: "Needs help with toileting", interventions: ["Offer toileting every 2-3 hours and at bedtime", "Assist with clothing and hygiene at toileting", "Full assist with toileting and hygiene; check and change every 2 hours"], frequency: "EVERY_SHIFT", shifts: "day,evening,night" },
  { key: "CONTINENCE", label: "Continence", levels: ["Continent", "Occasional accidents", "Frequently incontinent", "Incontinent of bladder and bowel"], need: "Incontinence care", interventions: ["Provide briefs as needed; monitor", "Check briefs every 2-3 hours; barrier cream after changes", "Check and change every 2 hours and as needed; skin check daily"], frequency: "EVERY_SHIFT", shifts: "day,evening,night" },
  { key: "MOBILITY", label: "Mobility / transfers", levels: ["Independent", "Uses device independently", "Needs 1 staff for transfers / walking", "Needs 2 staff or mechanical lift"], need: "Needs help with mobility and transfers", interventions: ["Keep walker / cane within reach; encourage walking", "Stand-by assist with transfers and walking with device", "2 staff or lift for all transfers; reposition every 2 hours"], frequency: "EVERY_SHIFT", shifts: "day,evening,night" },
  { key: "EATING", label: "Eating", levels: ["Independent", "Needs setup / cutting food", "Needs cueing and some feeding help", "Fed by staff"], need: "Needs help at meals", interventions: ["Set up tray, open containers, cut food", "Sit with resident at meals; cue and assist; record % eaten", "Feed resident; follow diet texture; record % eaten and fluids"], frequency: "DAILY", shifts: "day,evening" },
  { key: "COGNITION", label: "Memory / cognition", levels: ["Alert and oriented", "Mild forgetfulness", "Moderate impairment; needs daily cueing", "Severe impairment"], need: "Memory impairment", interventions: ["Gentle reminders for appointments and activities", "Daily orientation cues; simple one-step instructions; invite to activities", "Constant supervision in secure unit; structured routine; reassurance"], frequency: "EVERY_SHIFT", shifts: "day,evening,night" },
  { key: "BEHAVIOR", label: "Behaviors", levels: ["None", "Occasional anxiety / restlessness", "Frequent behaviors needing redirection", "Behaviors putting self or others at risk"], need: "Behaviors needing support", interventions: ["Monitor mood; offer reassurance", "Redirect with music, walks, snacks; document behaviors and triggers", "1:1 approach during episodes; notify nurse; document every episode"], frequency: "EVERY_SHIFT", shifts: "day,evening,night" },
  { key: "FALL_RISK", label: "Fall risk", levels: ["Low", "Moderate (1 fall in 6 months)", "High (2+ falls, unsteady)", "Very high"], need: "At risk for falls", interventions: ["Non-slip footwear; clear pathways", "Night light; call light in reach; hourly rounding at night", "Bed in low position, floor mat, bed/chair alarm, check every hour"], frequency: "EVERY_SHIFT", shifts: "day,evening,night" },
  { key: "SKIN", label: "Skin integrity", levels: ["Intact, low risk", "At risk (thin skin, limited movement)", "Current redness or minor wound", "Pressure injury / open wound"], need: "Skin at risk", interventions: ["Weekly skin check with shower", "Daily skin check; moisturize; reposition every 2-3 hours", "Treatment per order; reposition every 2 hours; notify nurse of any change"], frequency: "DAILY", shifts: "day" },
  { key: "SLEEP", label: "Sleep / night needs", levels: ["Sleeps through", "Up once or twice", "Up often; needs help back to bed", "Wanders at night"], need: "Night-time needs", interventions: ["Check every 2 hours overnight", "Offer toileting and reassurance when awake", "Hourly checks; redirect back to bed; monitor exit doors"], frequency: "EVERY_SHIFT", shifts: "night" },
];

export const CARE_LEVELS = [
  { level: 1, min: 0, label: "Level 1: minimal assistance" },
  { level: 2, min: 6, label: "Level 2: light assistance" },
  { level: 3, min: 13, label: "Level 3: moderate assistance" },
  { level: 4, min: 20, label: "Level 4: extensive assistance" },
  { level: 5, min: 27, label: "Level 5: total care" },
];

export function careLevelFor(total: number) {
  return [...CARE_LEVELS].reverse().find((l) => total >= l.min)!.level;
}

export function careLevelLabel(level: number | null | undefined) {
  return CARE_LEVELS.find((l) => l.level === level)?.label ?? "Not assessed";
}

export const ASSESSMENT_TYPES: Record<string, string> = {
  ADMISSION: "Admission",
  QUARTERLY: "Quarterly review",
  CHANGE_OF_CONDITION: "Change of condition",
};

export const FREQ_LABELS: Record<string, string> = {
  EVERY_SHIFT: "Morning, evening & overnight",
  DAILY: "Daily",
  WEEKLY: "Weekly / scheduled days",
  AS_NEEDED: "As needed",
};

export const ADL_STATUS: Record<string, string> = {
  DONE: "Done",
  REFUSED: "Refused",
  NOT_NEEDED: "Not needed",
  AWAY: "Resident away",
};

export const ASSIST_LEVELS: Record<string, string> = {
  INDEPENDENT: "Independent",
  SETUP: "Setup / cueing",
  ONE_ASSIST: "1-person assist",
  TWO_ASSIST: "2-person assist",
  TOTAL: "Total care",
};

/** Care plan lines for an assessment's scores. */
export function planFromScores(scores: Record<string, number>) {
  return DOMAINS.filter((d) => (scores[d.key] ?? 0) > 0).map((d) => ({
    domain: d.key,
    need: `${d.need} (${d.levels[scores[d.key]].toLowerCase()})`,
    intervention: d.interventions[scores[d.key] - 1],
    frequency: d.frequency,
    shifts: d.shifts,
  }));
}
