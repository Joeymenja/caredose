import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { STATUS_LABELS } from "@/lib/schedule";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="text-3xl font-semibold leading-tight text-slate-900 md:text-[2.15rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  UPCOMING: "bg-slate-100 text-slate-600",
  DUE: "bg-amber-100 text-amber-900 ring-1 ring-amber-300",
  LATE: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
  GIVEN: "bg-brand-100 text-brand-800",
  REFUSED: "bg-orange-100 text-orange-800",
  HELD: "bg-sky-100 text-sky-800",
  AWAY: "bg-violet-100 text-violet-800",
  UNAVAILABLE: "bg-fuchsia-100 text-fuchsia-800",
  ON_HOLD: "bg-slate-200 text-slate-700",
  ACTIVE: "bg-brand-100 text-brand-800",
  DISCONTINUED: "bg-slate-200 text-slate-600 line-through",
  DISCHARGED: "bg-slate-200 text-slate-600",
  OPEN: "bg-clay-100 text-clay-700",
  CLOSED: "bg-slate-100 text-slate-600",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700"}`}>
      {label ?? STATUS_LABELS[status] ?? status.replace("_", " ").toLowerCase()}
    </span>
  );
}

type Tone = "slate" | "rose" | "amber" | "violet" | "brand" | "clay" | "sky";
const TONES: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700",
  rose: "bg-rose-100 text-rose-800",
  amber: "bg-amber-100 text-amber-900",
  violet: "bg-violet-100 text-violet-800",
  brand: "bg-brand-100 text-brand-800",
  clay: "bg-clay-100 text-clay-700",
  sky: "bg-sky-100 text-sky-800",
};

export function Tag({ children, tone = "slate", title }: { children: React.ReactNode; tone?: Tone; title?: string }) {
  return <span title={title} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tracking-wide ${TONES[tone]}`}>{children}</span>;
}

/** Resident photo for identification at med pass, or a colored initials badge if none. */
export function Avatar({ first, last, color, photo, size = 48 }: { first: string; last: string; color: string; photo?: string | null; size?: number }) {
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt={`${first} ${last}`} width={size} height={size} className="shrink-0 rounded-full object-cover shadow-soft ring-2 ring-paper" style={{ width: size, height: size }} />;
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white shadow-soft ring-2 ring-paper"
      style={{ background: color, width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {first[0]}
      {last[0]}
    </div>
  );
}

export function Stat({ label, value, tone = "slate", href, hint }: { label: string; value: number | string; tone?: "slate" | "amber" | "rose" | "brand" | "clay"; href?: string; hint?: string }) {
  const tones = {
    slate: "text-slate-900",
    amber: "text-amber-600",
    rose: "text-rose-600",
    brand: "text-brand-700",
    clay: "text-clay-600",
  };
  const body = (
    <div className="card h-full p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className="eyebrow">{label}</div>
      <div className={`mt-1 text-[2rem] font-semibold leading-none ${tones[tone]}`} style={{ fontFamily: "var(--font-display)" }}>{value}</div>
      {hint && <div className="mt-1.5 text-xs text-slate-500">{hint}</div>}
    </div>
  );
  return href ? <Link href={href} className="block h-full">{body}</Link> : body;
}

export function Section({ title, action, children, className = "" }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-m3-lg bg-slate-100/70 px-6 py-8 text-center text-sm text-slate-600">
      <span className="text-brand-700" aria-hidden>{icon ?? <CircleCheck size={24} />}</span>
      {children}
    </div>
  );
}

/** Staff initials rendered like a pen mark on a paper MAR. */
export function Initials({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`initials animate-ink ${className}`}>{children}</span>;
}

export function residentName(r: { firstName: string; lastName: string; preferredName?: string | null }) {
  return `${r.firstName}${r.preferredName ? ` "${r.preferredName}"` : ""} ${r.lastName}`;
}

export function Banner({ tone = "clay", children }: { tone?: "clay" | "rose" | "amber" | "brand" | "sky"; children: React.ReactNode }) {
  const t = {
    clay: "border-clay-200 bg-clay-50 text-clay-700",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    brand: "border-brand-200 bg-brand-50 text-brand-800",
    sky: "border-sky-200 bg-sky-50 text-sky-900",
  }[tone];
  return <div className={`rounded-2xl border px-4 py-3 text-sm ${t}`}>{children}</div>;
}
