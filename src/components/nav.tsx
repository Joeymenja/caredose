"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Pill, ClipboardCheck, Users, AlertTriangle, ShieldCheck, Package, FileText, MessageSquareText,
  UserCog, ScrollText, Syringe, Home, GraduationCap, FolderCheck, Luggage,
} from "lucide-react";

const ICONS = {
  dashboard: LayoutDashboard, pass: Pill, charting: ClipboardCheck, residents: Users, incidents: AlertTriangle,
  controlled: ShieldCheck, inventory: Package, reports: FileText, notes: MessageSquareText, users: UserCog,
  audit: ScrollText, injections: Syringe, homes: Home, training: GraduationCap, binder: FolderCheck, passes: Luggage,
};

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; tone?: "alert" | "info"; group?: string };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  let lastGroup: string | undefined;
  return (
    <nav className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
      {items.map((it) => {
        const active = it.href === "/" ? path === "/" : path === it.href || path.startsWith(it.href + "/");
        const Icon = ICONS[it.icon];
        const header = it.group && it.group !== lastGroup ? it.group : null;
        lastGroup = it.group;
        return (
          <div key={it.href} className="contents">
            {header && <div className="eyebrow mt-4 hidden px-3 pb-1 md:block">{header}</div>}
            <Link
              href={it.href}
              className={`group flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition ${
                active ? "bg-brand-600 text-white shadow-soft" : "text-slate-700 hover:bg-white hover:text-slate-900"
              }`}
            >
              <Icon size={18} strokeWidth={2} className={active ? "text-brand-100" : "text-slate-400 group-hover:text-brand-600"} />
              <span className="flex-1">{it.label}</span>
              {!!it.badge && (
                <span
                  className={`min-w-5 rounded-full px-1.5 py-px text-center text-[11px] font-extrabold ${
                    active ? "bg-white/25 text-white" : it.tone === "info" ? "bg-slate-200 text-slate-700" : "bg-clay-500 text-white"
                  }`}
                >
                  {it.badge}
                </span>
              )}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}
