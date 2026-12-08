/** CareDose mark: a folded paper record with a hand-drawn check, the moment a dose is signed. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M8 4h17l9 9v19a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" fill="#2f7358" />
      <path d="M25 4v6a3 3 0 0 0 3 3h6z" fill="#7fbb9f" />
      <path d="M11.5 21.5c2 1.6 3.6 3.4 5 5.6 3-6.2 7-10.6 12-13.6" fill="none" stroke="#fffdf8" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="31" cy="31" r="3.2" fill="#d0744b" />
    </svg>
  );
}

export function Logo({ large = false }: { large?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Mark size={large ? 44 : 30} />
      <span className={`font-display font-semibold tracking-tight text-slate-900 ${large ? "text-3xl" : "text-xl"}`} style={{ fontFamily: "var(--font-display)" }}>
        Care<span className="italic text-brand-600">Dose</span>
      </span>
    </div>
  );
}
