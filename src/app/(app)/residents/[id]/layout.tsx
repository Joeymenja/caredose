import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertResidentAccess } from "@/lib/homes";
import { ResidentBar } from "@/components/resident-bar";
import { residentBarProps } from "@/lib/resident-bar";

// Every resident screen (chart, MAR, vitals, care plan, orders) keeps the
// resident's identity and safety basics pinned at the top.
export default async function ResidentLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  let r = null;
  try {
    await assertResidentAccess(user, id);
    r = await db.resident.findUnique({ where: { id } });
  } catch {
    // The page itself shows the not-found or access error.
  }
  return (
    <>
      {r && <ResidentBar r={residentBarProps(r)} />}
      {children}
    </>
  );
}
