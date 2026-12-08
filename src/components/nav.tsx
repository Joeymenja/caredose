"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Users, History, KeyRound, House, LayoutGrid, Lock, MessageCircle } from "lucide-react";

const ICONS = { residents: Users, catchup: History, keys: KeyRound, messages: MessageCircle, houses: House, more: LayoutGrid };

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; match?: string[] };

function isActive(path: string, it: NavItem) {
  const prefixes = [it.href, ...(it.match ?? [])];
  return prefixes.some((p) => (p === "/" ? path === "/" : path === p || path.startsWith(p + "/")));
}

/**
 * Material 3 navigation: a rail on tablets and desktops, a bottom bar on phones.
 * Only the places staff use on the floor; everything else lives under More.
 */
export function NavRail({ items, lockAction }: { items: NavItem[]; lockAction: () => Promise<void> }) {
  const path = usePathname();
  return (
    <>
      <nav aria-label="Main" className="no-print sticky top-0 hidden h-screen w-[88px] shrink-0 flex-col items-center gap-3 bg-slate-100 py-5 md:flex">
        {items.map((it) => <RailItem key={it.href} it={it} active={isActive(path, it)} />)}
        <form action={lockAction} className="mt-auto">
          <button className="group flex w-20 flex-col items-center gap-1 py-1" aria-label="Lock and switch user">
            <span className="flex h-8 w-14 items-center justify-center rounded-full transition group-hover:bg-slate-900/[0.08]"><Lock size={22} className="text-slate-700" /></span>
            <span className="text-xs font-semibold text-slate-700">Lock</span>
          </button>
        </form>
      </nav>
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-30 flex h-20 items-center justify-around border-t border-slate-200 bg-slate-100 md:hidden">
        {items.map((it) => <RailItem key={it.href} it={it} active={isActive(path, it)} />)}
      </nav>
    </>
  );
}

function RailItem({ it, active }: { it: NavItem; active: boolean }) {
  const Icon = ICONS[it.icon];
  return (
    <Link href={it.href} className="group flex w-20 flex-col items-center gap-1 py-1" aria-current={active ? "page" : undefined}>
      <span className={`relative flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-brand-100" : "group-hover:bg-slate-900/[0.08]"}`}>
        <Icon size={22} strokeWidth={active ? 2.4 : 2} className={active ? "text-brand-900" : "text-slate-700"} />
        {!!it.badge && (
          <span className="absolute -right-0.5 -top-1 min-w-4 rounded-full bg-rose-700 px-1 text-center text-[11px] leading-4 font-bold text-white">{it.badge > 99 ? "99+" : it.badge}</span>
        )}
      </span>
      <span className={`text-xs font-semibold ${active ? "text-slate-900" : "text-slate-700"}`}>{it.label}</span>
    </Link>
  );
}
