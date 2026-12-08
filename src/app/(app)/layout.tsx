import { requireUser, IDLE_MINUTES, medTrainingStatus } from "@/lib/auth";
import { can, ROLE_SHORT, type Role } from "@/lib/roles";
import { Nav, type NavItem } from "@/components/nav";
import { Logo } from "@/components/logo";
import { lockAndSwitch } from "@/app/login/actions";
import { getPassBoard, pendingAcks } from "@/lib/queries";
import { getActiveHome, homesFor, HOME_TYPES } from "@/lib/homes";
import { db } from "@/lib/db";
import { IdleGuard } from "@/components/idle-guard";
import { HomeSwitcher } from "@/components/home-switcher";
import { Clock } from "@/components/clock";
import { Repeat } from "lucide-react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const homes = await homesFor(user);
  const home = await getActiveHome(user);
  const board = await getPassBoard(home?.id);
  const openIncidents = await db.incident.count({ where: { status: "OPEN", resident: { homeId: home?.id ?? "__none__" } } });
  const acks = await pendingAcks(user.id, home?.id);
  const onPass = await db.leavePass.count({ where: { returnedAt: null, resident: { homeId: home?.id ?? "__none__" } } });
  const training = await medTrainingStatus(user);
  const urgent = board.totals.due + board.totals.late + board.totals.followUps;

  const items: NavItem[] = [
    { href: "/", label: "Today", icon: "dashboard" },
    { href: "/pass", label: "Med pass", icon: "pass", badge: urgent + acks.length },
    { href: "/injections", label: "Injections", icon: "injections", badge: board.totals.injectionsDue },
    { href: "/passes", label: "Home passes", icon: "passes", badge: onPass, tone: "info" },
    { href: "/residents", label: "Residents", icon: "residents", group: "Care" },
    { href: "/charting", label: "Daily charting", icon: "charting" },
    { href: "/notes", label: "Handoff notes", icon: "notes" },
    { href: "/incidents", label: "Incidents", icon: "incidents", badge: openIncidents },
    { href: "/controlled", label: "Controlled meds", icon: "controlled", group: "Meds & records" },
    { href: "/inventory", label: "Refills & stock", icon: "inventory", badge: board.totals.lowStock },
    { href: "/reports", label: "Reports", icon: "reports" },
    { href: "/binder", label: "Survey binder", icon: "binder" },
  ];
  if (can(user.role, "manageTraining")) items.push({ href: "/admin/training", label: "Training", icon: "training", group: "Admin" });
  if (can(user.role, "manageUsers")) items.push({ href: "/admin/users", label: "Staff", icon: "users", group: can(user.role, "manageTraining") ? "Admin" : "Admin" });
  if (can(user.role, "manageUsers")) items.push({ href: "/admin/homes", label: "Homes & devices", icon: "homes", group: "Admin" });
  if (can(user.role, "viewAudit")) items.push({ href: "/admin/audit", label: "Audit trail", icon: "audit", group: "Admin" });

  const tz = process.env.FACILITY_TZ ?? "America/Phoenix";
  const typeLabels = Object.fromEntries(Object.entries(HOME_TYPES).map(([k, v]) => [k, v.short]));

  return (
    <div className="min-h-screen md:flex">
      <IdleGuard minutes={IDLE_MINUTES} />
      <aside className="no-print border-b border-slate-200 bg-slate-100/80 p-3 backdrop-blur md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-4">
        <div className="mb-3 flex items-center justify-between gap-3 md:mb-5 md:block">
          <Logo />
          <div className="md:mt-5"><Clock tz={tz} /></div>
        </div>
        <div className="mb-3 hidden md:block">
          <HomeSwitcher homes={homes.map((h) => ({ id: h.id, name: h.name, type: h.type, color: h.color }))} activeId={home?.id} typeLabels={typeLabels} />
        </div>
        <Nav items={items} />
        <div className="mt-auto hidden pt-5 md:block">
          <div className="rounded-2xl border border-slate-200 bg-paper p-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-800">{user.initials}</span>
              <div className="min-w-0">
                <a href="/account" className="block truncate text-sm font-bold hover:underline">{user.name}</a>
                <div className="text-[11px] text-slate-500">{ROLE_SHORT[user.role as Role]}</div>
              </div>
            </div>
            <form action={lockAndSwitch.bind(null, "switch")} className="mt-3">
              <button className="btn-secondary btn-sm w-full"><Repeat size={13} /> Sign off &amp; switch user</button>
            </form>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8 lg:p-10">
        {training.required && !training.ok && (
          <div className="no-print mx-auto mb-5 max-w-6xl rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <b>You can&apos;t sign for medications right now.</b> Your medication assistance training is {training.record ? "expired" : "not on file"}. Ask your manager to update it.
          </div>
        )}
        {!home && (
          <div className="mx-auto mb-5 max-w-6xl rounded-2xl border border-clay-200 bg-clay-50 px-4 py-3 text-sm text-clay-700">
            You aren&apos;t assigned to a home yet. Ask an administrator to add you to one.
          </div>
        )}
        <div className="mx-auto max-w-6xl animate-rise">{children}</div>
        <form action={lockAndSwitch.bind(null, "switch")} className="no-print mt-10 md:hidden">
          <button className="btn-secondary btn-sm">Sign off ({user.name})</button>
        </form>
      </main>
    </div>
  );
}
