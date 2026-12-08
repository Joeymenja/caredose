/** CareDose mark: a rounded tile holding a capsule, in the Material 3 primary colors. */
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect width="40" height="40" rx="12" fill="#3b6a55" />
      <g transform="rotate(-35 20 20)">
        <rect x="9" y="14.5" width="22" height="11" rx="5.5" fill="#bdedd5" />
        <path d="M20 14.5h5.5a5.5 5.5 0 0 1 0 11H20z" fill="#ffffff" />
      </g>
    </svg>
  );
}

export function Logo({ large = false }: { large?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Mark size={large ? 44 : 32} />
      <span className={`font-medium tracking-tight text-slate-900 ${large ? "text-3xl" : "text-xl"}`}>CareDose</span>
    </div>
  );
}
