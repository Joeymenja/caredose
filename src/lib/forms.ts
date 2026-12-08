import { z } from "zod";

export const FIELD_TYPES = {
  text: "Short answer",
  long: "Paragraph",
  number: "Number",
  date: "Date",
  time: "Time",
  yesno: "Yes / No",
  choice: "Pick one",
  check: "Checklist (pick any)",
  signature: "Signature (type full name)",
} as const;
export type FieldType = keyof typeof FIELD_TYPES;

export const fieldSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1, "Every question needs a label").max(300),
  type: z.enum(Object.keys(FIELD_TYPES) as [FieldType, ...FieldType[]]),
  options: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  required: z.boolean().optional(),
  help: z.string().max(300).optional(),
});
export type FormField = z.infer<typeof fieldSchema>;

export function parseFields(json: string): FormField[] {
  const r = z.array(fieldSchema).min(1, "Add at least one question").max(60).safeParse(JSON.parse(json || "[]"));
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? "The form has a problem");
  for (const f of r.data) if ((f.type === "choice" || f.type === "check") && !f.options?.length) throw new Error(`"${f.label}" needs at least one option`);
  return r.data;
}

/** Pull answers for a template's fields out of submitted form data. */
export function readAnswers(fields: FormField[], form: FormData) {
  const out: Record<string, string | string[]> = {};
  for (const f of fields) {
    const key = `f_${f.id}`;
    const v = f.type === "check" ? form.getAll(key).map(String).filter((x) => f.options?.includes(x)) : String(form.get(key) ?? "").trim();
    if (f.required && (Array.isArray(v) ? v.length === 0 : !v)) throw new Error(`Answer "${f.label}"`);
    if (f.type === "choice" && v && !f.options?.includes(v as string)) throw new Error(`Pick an option for "${f.label}"`);
    out[f.id] = Array.isArray(v) ? v : v.slice(0, 4000);
  }
  return out;
}

export function showAnswer(f: FormField, v: string | string[] | undefined) {
  if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (f.type === "yesno") return v === "yes" ? "Yes" : v === "no" ? "No" : v;
  return v;
}
