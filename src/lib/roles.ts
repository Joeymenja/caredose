export const ROLES = ["ADMIN", "NURSE", "BHP", "BHT", "MEDTECH", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  NURSE: "Nurse",
  BHP: "Behavioral health professional",
  BHT: "Behavioral health tech",
  MEDTECH: "Med tech / caregiver",
  VIEWER: "Read only",
};

export const ROLE_SHORT: Record<Role, string> = {
  ADMIN: "Admin",
  NURSE: "RN/LPN",
  BHP: "BHP",
  BHT: "BHT",
  MEDTECH: "Caregiver",
  VIEWER: "Viewer",
};

/** What each role may do. Checked on the server in every action. */
export const CAN = {
  administer: ["ADMIN", "NURSE", "BHP", "BHT", "MEDTECH"],
  manageOrders: ["ADMIN", "NURSE", "BHP"],
  manageResidents: ["ADMIN", "NURSE", "BHP"],
  inventory: ["ADMIN", "NURSE", "BHP", "BHT", "MEDTECH"],
  witness: ["ADMIN", "NURSE", "BHP", "BHT", "MEDTECH"],
  notes: ["ADMIN", "NURSE", "BHP", "BHT", "MEDTECH"],
  manageUsers: ["ADMIN"],
  manageTraining: ["ADMIN", "NURSE", "BHP"],
  viewAudit: ["ADMIN"],
  allHomes: ["ADMIN"],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof CAN;

export function can(role: string | undefined, permission: Permission) {
  return !!role && (CAN[permission] as readonly string[]).includes(role);
}

/** Roles whose med assistance depends on a current medication training record. */
export const NEEDS_MED_TRAINING: readonly string[] = ["BHT", "MEDTECH"];

/**
 * Roles that must use two-step sign-in for password logins (people who can change orders,
 * users or settings from anywhere). Floor staff on a registered house tablet sign in with
 * tablet + PIN, which is already two factors (something you have, something you know).
 * Override with MFA_REQUIRED_ROLES="ADMIN,NURSE".
 */
export function mfaRequired(role: string) {
  const list = (process.env.MFA_REQUIRED_ROLES ?? "ADMIN").split(",").map((r) => r.trim()).filter(Boolean);
  return list.includes(role);
}

/**
 * Who may enter, change, hold or stop med orders: nurses, BHPs and admins, plus any staff member
 * the administrator has made a med coordinator (common in BHRFs where a lead BHT keeps the med list).
 * Every new order still needs a second staff member's check against the prescription.
 */
export function canManageOrders(user: { role: string; canEnterOrders?: boolean } | null | undefined) {
  return !!user && (can(user.role, "manageOrders") || (!!user.canEnterOrders && can(user.role, "administer")));
}
