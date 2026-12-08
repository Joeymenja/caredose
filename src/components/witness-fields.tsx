export function WitnessFields({ optional = false }: { optional?: boolean }) {
  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50 p-3">
      <div className="mb-2 text-xs font-bold uppercase tracking-wide text-violet-800">
        Witness sign-off {optional ? "(optional)" : "(second staff member)"}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="witnessUser" className="input" placeholder="Witness username" autoComplete="off" autoCapitalize="none" required={!optional} />
        <input name="witnessPass" type="password" className="input" placeholder="Witness password" autoComplete="new-password" required={!optional} />
      </div>
    </div>
  );
}
