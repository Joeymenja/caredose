"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { DOC_CATEGORIES, DOC_TYPES, MAX_DOC_BYTES } from "@/lib/documents";
import type { FormState } from "@/components/action-form";

const date = (v: FormDataEntryValue | null) => (v && String(v) ? new Date(`${v}T12:00:00`) : null);

/** Add a file to a resident's record or a staff member's file. */
export async function uploadDocument(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser();
    const residentId = String(form.get("residentId") ?? "") || null;
    const staffId = String(form.get("staffId") ?? "") || null;
    if (!residentId && !staffId) return { error: "Choose whose file this goes in" };
    if (residentId) {
      if (!can(user.role, "notes")) return { error: "Your role can't add documents" };
      await assertResidentAccess(user, residentId);
    }
    if (staffId && !can(user.role, "manageUsers") && staffId !== user.id) return { error: "Only an admin can add to someone else's staff file" };

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload" };
    if (file.size > MAX_DOC_BYTES) return { error: "That file is over 10 MB. Scan at a lower resolution or split it." };
    if (!DOC_TYPES.includes(file.type)) return { error: "Upload a PDF or a photo (JPEG, PNG)" };
    const category = String(form.get("category") ?? "OTHER");
    if (!DOC_CATEGORIES[category]) return { error: "Pick what kind of document it is" };
    const title = String(form.get("title") ?? "").trim() || file.name.replace(/\.[^.]+$/, "");

    const doc = await db.document.create({
      data: {
        residentId, staffId, title: title.slice(0, 200), category,
        fileName: file.name.slice(0, 200), mimeType: file.type, size: file.size,
        data: Buffer.from(await file.arrayBuffer()),
        signedOn: date(form.get("signedOn")), expiresAt: date(form.get("expiresAt")),
        note: String(form.get("note") ?? "").slice(0, 1000), uploadedById: user.id,
      },
      select: { id: true },
    });
    await audit(user.id, "DOC_UPLOADED", "Document", doc.id, { residentId, staffId, category, title, size: file.size });
    revalidatePath(residentId ? `/residents/${residentId}/documents` : `/admin/users/${staffId}/documents`);
    revalidatePath("/documents");
    return { message: `Saved "${title}"` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

/** Documents are archived, never deleted: a replaced consent stays in the record. */
export async function archiveDocument(id: string) {
  const user = await assertUser();
  const doc = await db.document.findUnique({ where: { id }, select: { residentId: true, staffId: true, title: true } });
  if (!doc) throw new Error("Document not found");
  if (doc.residentId) {
    if (!can(user.role, "manageResidents")) throw new Error("Only a nurse, BHP or admin can archive resident documents");
    await assertResidentAccess(user, doc.residentId);
  } else if (!can(user.role, "manageUsers")) throw new Error("Only an admin can archive staff documents");
  await db.document.update({ where: { id }, data: { archivedAt: new Date(), archivedById: user.id } });
  await audit(user.id, "DOC_ARCHIVED", "Document", id, { title: doc.title });
  revalidatePath(doc.residentId ? `/residents/${doc.residentId}/documents` : `/admin/users/${doc.staffId}/documents`);
  revalidatePath("/documents");
}
