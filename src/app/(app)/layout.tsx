import { requireUser } from "@/lib/auth";
import { can, ROLE_LABELS, type Role } from "@/lib/roles";
import { Nav, type NavItem } from "@/components/nav";
import { Logo } from "@/components/logo";
import { logout } from "@/app/login/actions";
import { getPassBoard } from "@/lib/queries";
import { currentShift } from "@/lib/schedule";
import { db } from "@/lib/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const board = await getPassBoard();
  const openIncidents = await db.incident.count({ where: { status: "OPEN" } });
  const urgent = board.totals.due + board.totals.late + board.totals.followUps;

  const items: NavItem[] = [
    { href: "/", label: "Dashboard" },
    { href: "/pass", label: "Med pass", badge: urgent },
    { href: "/charting", label: "Care charting" },
    { href: "/residents", label: "Residents" },
    { href: "/incidents", label: "Incidents", badge: openIncidents },
    { href: "/controlled", label: "Controlled meds" },
    { href: "/inventory", label: "Refills & stock", badge: board.totals.lowStock },
    { href: "/reports", label: "Reports" },
    { href: "/notes", label: "Shift notes" },
  ];
  if (can(user.role, "manageUsers")) items.push({ href: "/admin/users", label: "Staff" });
  if (can(user.role, "viewAudit")) items.push({ href: "/admin/audit", label: "Audit trail" });

  const shift = currentShift();

  return (
    <div className="min-h-screen md:flex">
      <aside className="no-print border-b border-slate-200 bg-white p-3 md:sticky md:top-0 md:flex md:h-screen md:w-60 md:flex-col md:border-b-0 md:border-r md:p-4">
        <div className="mb-3 flex items-center justify-between md:mb-6 md:block">
          <Logo />
          <div className="text-xs text-slate-500 md:mt-1">{shift.label} shift</div>
        </div>
        <Nav items={items} />
        <div className="mt-auto hidden border-t border-slate-200 pt-4 md:block">
          <div className="text-sm font-semibold">{user.name}</div>
          <div className="text-xs text-slate-500">{ROLE_LABELS[user.role as Role]}</div>
          <form action={logout} className="mt-2">
            <button className="text-xs font-semibold text-brand-700 hover:underline">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
        <form action={logout} className="no-print mt-8 md:hidden">
          <button className="text-xs font-semibold text-brand-700">Sign out ({user.name})</button>
        </form>
      </main>
    </div>
  );
}
