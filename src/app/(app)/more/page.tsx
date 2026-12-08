import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import {
  LayoutDashboard, Syringe, Luggage, ClipboardCheck, MessageSquareText, TriangleAlert, ShieldCheck, Package, FileText, FolderCheck,
  GraduationCap, UserCog, House, ScrollText, UserRound, Printer, Users, ChevronRight, Archive, CircleHelp,
  MessageCircle, CalendarDays, CalendarClock, ClipboardList, FolderOpen,
} from "lucide-react";

type Item = { href: string; label: string; hint: string; icon: React.ComponentType<{ size?: number; className?: string }> };

/** Everything that isn't part of the med pass: the office side of CareDose. */
export default async function More() {
  const user = await requireUser();
  const groups: { title: string; items: Item[] }[] = [
    {
      title: "On the floor",
      items: [
        { href: "/help", label: "How do I…?", hint: "Step by step for every med room job", icon: CircleHelp },
        { href: "/overview", label: "House overview", hint: "Today's numbers at a glance", icon: LayoutDashboard },
        { href: "/injections", label: "Injections", hint: "Long-acting shots and due dates", icon: Syringe },
        { href: "/passes", label: "Home passes", hint: "Send meds out and count them back in", icon: Luggage },
        { href: "/charting", label: "Daily charting", hint: "Care plan tasks", icon: ClipboardCheck },
        { href: "/notes", label: "Notes", hint: "Leave a note for whoever's next", icon: MessageSquareText },
        { href: "/messages", label: "Messages", hint: "Private messages between staff", icon: MessageCircle },
        { href: "/calendar", label: "Calendar", hint: "Appointments, groups, outings", icon: CalendarDays },
        { href: "/forms", label: "Forms", hint: "Room checks, fridge temps, your own forms", icon: ClipboardList },
        { href: "/incidents", label: "Incidents", hint: "Falls, behaviors, med errors", icon: TriangleAlert },
      ],
    },
    {
      title: "Meds and records",
      items: [
        { href: "/residents", label: "Residents", hint: "Profiles, orders, face sheets", icon: Users },
        { href: "/controlled", label: "Controlled meds", hint: "Counts and history", icon: ShieldCheck },
        { href: "/inventory", label: "Refills and stock", hint: "Deliveries, refills, destruction", icon: Package },
        { href: "/reports", label: "Reports", hint: "MAR, refusals, PRN, psych", icon: FileText },
        { href: "/reports/downtime", label: "Downtime MAR", hint: "Print the next 72 hours in case the internet is down", icon: Printer },
        { href: "/documents", label: "Documents", hint: "Expired papers and files missing the basics", icon: FolderOpen },
        { href: "/binder", label: "Survey binder", hint: "Everything a surveyor asks for", icon: FolderCheck },
      ],
    },
  ];
  const admin: Item[] = [];
  admin.push({ href: "/schedule", label: "Staff schedule", hint: "Who's working when", icon: CalendarClock });
  if (can(user.role, "manageTraining")) admin.push({ href: "/admin/training", label: "Training", hint: "Who can pass meds", icon: GraduationCap });
  if (can(user.role, "manageUsers")) admin.push({ href: "/admin/users", label: "Staff", hint: "Accounts, roles, PINs", icon: UserCog }, { href: "/admin/homes", label: "Houses and tablets", hint: "Register a tablet to a house", icon: House });
  if (can(user.role, "manageResidents")) admin.push({ href: "/admin/retention", label: "Record keeping", hint: "How long to keep discharged residents' records", icon: Archive });
  if (can(user.role, "viewAudit")) admin.push({ href: "/admin/audit", label: "Audit trail", hint: "Every view and change, by whom", icon: ScrollText });
  if (admin.length) groups.push({ title: "Staff and admin", items: admin });
  groups.push({ title: "You", items: [{ href: "/account", label: "Your account", hint: "PIN, password, two-step sign-in", icon: UserRound }, { href: `/admin/users/${user.id}/documents`, label: "Your staff file", hint: "CPR card, fingerprint card, TB test", icon: FolderOpen }] });

  return (
    <>
      <h1 className="mb-6 text-[28px] leading-9 font-normal">More</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 px-4 text-sm font-semibold text-brand-800">{g.title}</h2>
            <ul className="overflow-hidden rounded-m3-xl bg-slate-100">
              {g.items.map((it) => (
                <li key={it.href} className="border-b border-slate-200 last:border-0">
                  <Link href={it.href} className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-slate-900/[0.04]">
                    <it.icon size={22} className="shrink-0 text-slate-700" />
                    <span className="flex-1"><span className="block font-medium">{it.label}</span><span className="block text-sm text-slate-700">{it.hint}</span></span>
                    <ChevronRight size={20} className="text-slate-500" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
