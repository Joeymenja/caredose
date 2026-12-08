export const ROLES = ["ADMIN", "NURSE", "MEDTECH", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  NURSE: "Nurse",
  MEDTECH: "Med tech",
  VIEWER: "Read only",
};

/** What each role may do. Checked on the server in every action. */
export const CAN = {
  administer: ["ADMIN", "NURSE", "MEDTECH"],
  manageOrders: ["ADMIN", "NURSE"],
  manageResidents: ["ADMIN", "NURSE"],
  inventory: ["ADMIN", "NURSE", "MEDTECH"],
  witness: ["ADMIN", "NURSE", "MEDTECH"],
  notes: ["ADMIN", "NURSE", "MEDTECH"],
  manageUsers: ["ADMIN"],
  viewAudit: ["ADMIN"],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof CAN;

export function can(role: string | undefined, permission: Permission) {
  return !!role && (CAN[permission] as readonly string[]).includes(role);
}
