import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { db } from "@/lib/db";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { retainUntil } from "@/lib/retention";

/**
 * Full record for one resident as a single JSON file: for a records request, a transfer,
 * a surveyor, or the facility's own archive when leaving CareDose. Every export is audited.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Signed out" }, { status: 401 });
  if (!can(user.role, "manageResidents")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { id } = await params;
  try { await assertResidentAccess(user, id); } catch { return NextResponse.json({ error: "Not found" }, { status: 404 }); }

  const resident = await db.resident.findUnique({
    where: { id },
    include: {
      home: true,
      orders: { include: { inventory: true, acks: { include: { user: { select: { name: true, initials: true, role: true } } } } }, orderBy: { startDate: "asc" } },
      administrations: { include: { user: { select: { name: true, initials: true, role: true } }, followUpBy: { select: { name: true, initials: true } } }, orderBy: { recordedAt: "asc" } },
      vitals: { orderBy: { takenAt: "asc" } },
      assessments: { orderBy: { createdAt: "asc" } },
      carePlanItems: true,
      adlEntries: { orderBy: { createdAt: "asc" } },
      incidents: { orderBy: { occurredAt: "asc" } },
      documents: { select: { id: true, title: true, category: true, fileName: true, mimeType: true, size: true, signedOn: true, expiresAt: true, uploadedAt: true, archivedAt: true, uploadedBy: { select: { name: true } } } },
      forms: { include: { template: { select: { name: true, fields: true } }, submittedBy: { select: { name: true } } } },
      events: { orderBy: { startsAt: "asc" } },
      notes: { orderBy: { createdAt: "asc" } },
      passes: { include: { meds: true } },
    },
  });
  if (!resident) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const entityIds = [resident.id, ...resident.orders.map((o) => o.id), ...resident.administrations.map((a) => a.id), ...resident.incidents.map((i) => i.id)];
  const auditTrail = await db.auditLog.findMany({ where: { entityId: { in: entityIds } }, include: { user: { select: { name: true, initials: true } } }, orderBy: { createdAt: "asc" } });
  const lastCare = resident.administrations.at(-1)?.recordedAt ?? null;

  await audit(user.id, "RECORD_EXPORTED", "Resident", id, { items: { orders: resident.orders.length, administrations: resident.administrations.length, audit: auditTrail.length } });

  const body = {
    exportedAt: new Date().toISOString(),
    exportedBy: { name: user.name, role: user.role },
    facility: process.env.FACILITY_NAME ?? "",
    retention: { rule: "A.R.S. 12-2297", keepUntil: retainUntil(resident, lastCare)?.toISOString() ?? "in care" },
    note: "Times are UTC. Corrected entries are kept with their correction reason (voidedAt / voidReason); nothing is removed.",
    resident,
    auditTrail,
  };
  const name = `${resident.lastName}-${resident.firstName}-record-${new Date().toISOString().slice(0, 10)}.json`.replace(/[^\w.-]/g, "_");
  return new NextResponse(JSON.stringify(body, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
}
