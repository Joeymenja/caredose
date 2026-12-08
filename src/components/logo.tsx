export function Logo({ large = false }: { large?: boolean }) {
  const s = large ? 40 : 28;
  return (
    <div className="flex items-center gap-2">
      <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#0e8a71" />
        <rect x="7" y="13" width="18" height="7" rx="3.5" fill="#fff" transform="rotate(-35 16 16.5)" />
        <rect x="16" y="13" width="9" height="7" rx="0" fill="#bdeee2" transform="rotate(-35 16 16.5)" />
      </svg>
      <span className={`font-extrabold tracking-tight text-slate-900 ${large ? "text-2xl" : "text-lg"}`}>
        Care<span className="text-brand-600">Dose</span>
      </span>
    </div>
  );
}
