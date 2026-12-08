import Link from "next/link";
import { STATUS_LABELS } from "@/lib/schedule";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  UPCOMING: "bg-slate-100 text-slate-600",
  DUE: "bg-amber-100 text-amber-800 ring-1 ring-amber-300",
  LATE: "bg-rose-100 text-rose-800 ring-1 ring-rose-300",
  GIVEN: "bg-emerald-100 text-emerald-800",
  REFUSED: "bg-orange-100 text-orange-800",
  HELD: "bg-sky-100 text-sky-800",
  AWAY: "bg-violet-100 text-violet-800",
  UNAVAILABLE: "bg-fuchsia-100 text-fuchsia-800",
  ON_HOLD: "bg-slate-200 text-slate-700",
  ACTIVE: "bg-emerald-100 text-emerald-800",
  DISCONTINUED: "bg-slate-200 text-slate-600 line-through",
  DISCHARGED: "bg-slate-200 text-slate-600",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700"}`}>
      {label ?? STATUS_LABELS[status] ?? status.replace("_", " ").toLowerCase()}
    </span>
  );
}

export function Tag({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "rose" | "amber" | "violet" | "brand" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    rose: "bg-rose-100 text-rose-800",
    amber: "bg-amber-100 text-amber-800",
    violet: "bg-violet-100 text-violet-800",
    brand: "bg-brand-100 text-brand-900",
  };
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${tones[tone]}`}>{children}</span>;
}

/** Resident photo for identification at med pass, or a colored initials badge if none. */
export function Avatar({ first, last, color, photo, size = 48 }: { first: string; last: string; color: string; photo?: string | null; size?: number }) {
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt={`${first} ${last}`} width={size} height={size} className="shrink-0 rounded-full object-cover ring-2 ring-white" style={{ width: size, height: size }} />;
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ background: color, width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {first[0]}
      {last[0]}
    </div>
  );
}

export function Stat({ label, value, tone = "slate", href }: { label: string; value: number | string; tone?: "slate" | "amber" | "rose" | "brand"; href?: string }) {
  const tones = {
    slate: "text-slate-900",
    amber: "text-amber-600",
    rose: "text-rose-600",
    brand: "text-brand-700",
  };
  const body = (
    <div className="card p-4 transition hover:border-brand-500">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-3xl font-bold ${tones[tone]}`}>{value}</div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</div>;
}

export function residentName(r: { firstName: string; lastName: string; preferredName?: string | null }) {
  return `${r.firstName}${r.preferredName ? ` "${r.preferredName}"` : ""} ${r.lastName}`;
}
