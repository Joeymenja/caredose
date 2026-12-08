export function WitnessFields({ optional = false, title }: { optional?: boolean; title?: string }) {
  return (
    <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
      <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-violet-800">
        {title ?? "Witness"} {optional ? "(optional)" : "(a second staff member signs too)"}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="witnessUser" className="input" placeholder="Witness username" autoComplete="off" autoCapitalize="none" required={!optional} />
        <input name="witnessPass" type="password" inputMode="text" className="input" placeholder="Witness PIN or password" autoComplete="new-password" required={!optional} />
      </div>
    </div>
  );
}
