/** Staff qualification types for Arizona residential settings, and how long each typically lasts. */
export const TRAINING_KINDS: Record<string, { label: string; months: number | null; required: boolean; hint: string }> = {
  MED_ASSIST: { label: "Medication assistance", months: 12, required: true, hint: "Assisting residents with self-administration (R9-10-718). Required to sign for meds." },
  CPR: { label: "CPR", months: 24, required: true, hint: "Hands-on certification" },
  FIRST_AID: { label: "First aid", months: 24, required: true, hint: "" },
  TB: { label: "TB screening", months: 12, required: true, hint: "Annual test or symptom screen" },
  FINGERPRINT: { label: "Fingerprint clearance card", months: 72, required: true, hint: "Level 1 card" },
  CPI: { label: "De-escalation / crisis prevention", months: 12, required: false, hint: "e.g. CPI, MANDT, SAMA" },
  ORIENTATION: { label: "Orientation", months: null, required: true, hint: "Facility policies, emergency plan, resident rights" },
};
