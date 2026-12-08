export const DOC_CATEGORIES: Record<string, string> = {
  CONSENT: "Consent",
  AGREEMENT: "Agreement",
  PRESCRIPTION: "Prescription or order",
  MEDICAL: "Medical record",
  ID: "ID card",
  INSURANCE: "Insurance card",
  CERTIFICATE: "Certificate or license",
  OTHER: "Other",
};

/** What residents' files usually hold in an Arizona BHRF, so staff know what's missing. */
export const RESIDENT_CHECKLIST = ["CONSENT", "AGREEMENT", "ID", "INSURANCE"] as const;

export const MAX_DOC_BYTES = 10 * 1024 * 1024;
export const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"];

export function fmtSize(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function expiryState(expiresAt: Date | null, now = new Date()) {
  if (!expiresAt) return null;
  const days = Math.floor((expiresAt.getTime() - now.getTime()) / 86400000);
  return days < 0 ? { tone: "rose" as const, text: "Expired" } : days <= 30 ? { tone: "amber" as const, text: `Expires in ${days} day${days === 1 ? "" : "s"}` } : null;
}
