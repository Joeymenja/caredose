export const INCIDENT_TYPES: Record<string, string> = {
  MED_ERROR: "Medication error",
  BEHAVIOR: "Behavior / altercation",
  SELF_HARM: "Self-harm or suicide risk",
  ELOPEMENT: "AWOL / left without notice",
  SUBSTANCE: "Substance use / contraband",
  EMERGENCY: "Police, ER or 911",
  FALL: "Fall",
  INJURY: "Injury (not a fall)",
  SKIN: "Skin tear / pressure injury",
  OTHER: "Other",
};

/** What went wrong, in the categories surveyors and pharmacists use. */
export const MED_ERROR_TYPES: Record<string, string> = {
  OMISSION: "Missed dose (not offered)",
  WRONG_TIME: "Given at the wrong time",
  WRONG_DOSE: "Wrong dose or strength",
  WRONG_MED: "Wrong medication",
  WRONG_RESIDENT: "Given to the wrong resident",
  WRONG_ROUTE: "Wrong route",
  DOCUMENTATION: "Documentation error (given, not signed)",
};
