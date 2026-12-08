import Link from "next/link";
import { requireUser, IDLE_MINUTES, medTrainingStatus } from "@/lib/auth";
import { NavRail, type NavItem } from "@/components/nav";
import { unreadThreads } from "@/lib/messages";
import { lockAndSwitch } from "@/app/login/actions";
import { getPassBoard } from "@/lib/queries";
import { getActiveHome, HOME_TYPES } from "@/lib/homes";
import { keysHolder } from "@/lib/keys";
import { catchUpCount } from "@/lib/catchup";
import { IdleGuard } from "@/components/idle-guard";
import { Clock } from "@/components/clock";
import { OfflineSync } from "@/components/offline-sync";
import { KeyRound, ChevronDown } from "lucide-react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const home = await getActiveHome(user);
  const board = await getPassBoard(home?.id);
  const training = await medTrainingStatus(user);
  const keys = await keysHolder(home?.id);
  const catchUp = await catchUpCount(user, home?.id);
  const unread = await unreadThreads(user.id);
  const tz = process.env.FACILITY_TZ ?? "America/Phoenix";

  const items: NavItem[] = [
    { href: "/pass", label: "Residents", icon: "residents", badge: board.totals.due + board.totals.late + board.totals.followUps + board.totals.reoffers, match: ["/residents"] },
    { href: "/", label: "Catch up", icon: "catchup", badge: catchUp },
    { href: "/keys", label: "Med keys", icon: "keys", match: ["/controlled"] },
    { href: "/messages", label: "Messages", icon: "messages", badge: unread },
    { href: "/houses", label: "Houses", icon: "houses" },
    { href: "/more", label: "More", icon: "more", match: ["/overview", "/injections", "/passes", "/charting", "/notes", "/incidents", "/inventory", "/reports", "/binder", "/admin", "/account", "/documents", "/calendar", "/schedule", "/forms"] },
  ];
  const mine = keys?.user.id === user.id;

  return (
    <div className="min-h-screen md:flex">
      <IdleGuard minutes={IDLE_MINUTES} />
      <OfflineSync />
      <NavRail items={items} lockAction={lockAndSwitch.bind(null, "switch")} />
      <div className="min-w-0 flex-1 pb-24 md:pb-0">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 bg-slate-50/95 px-4 backdrop-blur md:px-8">
          <Link href="/houses" className="flex min-w-0 items-center gap-2 rounded-full py-1.5 pl-1 pr-3 hover:bg-slate-900/[0.06]">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: home?.color ?? "#3b6a55" }} />
            <span className="min-w-0">
              <span className="block truncate text-base font-medium leading-tight">{home?.name ?? "No house"}</span>
              <span className="block text-xs text-slate-700">{home ? HOME_TYPES[home.type]?.short : "Pick a house"}</span>
            </span>
            <ChevronDown size={16} className="shrink-0 text-slate-700" />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block"><Clock tz={tz} compact /></div>
            <Link href="/keys" className={`chip ${mine ? "chip-on" : ""}`} title="Who has the med keys">
              <KeyRound size={16} />
              <span className="hidden sm:inline">Keys:</span> {keys ? (mine ? "You" : keys.user.name.split(" ")[0]) : "Not counted yet"}
            </Link>
            <Link href="/account" className="flex h-10 w-10 items-center justify-center rounded-full bg-clay-100 text-sm font-bold text-clay-700" title={`${user.name} (your account)`}>{user.initials}</Link>
          </div>
        </header>
        <main className="px-4 pb-10 pt-2 md:px-8">
          {training.required && !training.ok && (
            <div className="no-print mx-auto mb-5 max-w-6xl rounded-m3-lg bg-rose-50 px-4 py-3 text-sm text-rose-900">
              <b>You can&apos;t sign for medications right now.</b> Your medication assistance training is {training.record ? "expired" : "not on file"}. Ask your manager to update it.
            </div>
          )}
          {!home && (
            <div className="mx-auto mb-5 max-w-6xl rounded-m3-lg bg-clay-50 px-4 py-3 text-sm text-clay-700">
              You aren&apos;t assigned to a house yet. Ask an administrator to add you to one.
            </div>
          )}
          <div className="mx-auto max-w-6xl animate-rise">{children}</div>
        </main>
      </div>
    </div>
  );
}
