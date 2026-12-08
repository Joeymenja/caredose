"use client";

import { useActionState } from "react";
import { loginCode } from "../actions";

export function CodeForm() {
  const [state, action, pending] = useActionState(loginCode, undefined);
  return (
    <form action={action} className="space-y-4">
      <input name="code" className="input text-center text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus aria-label="6-digit code" />
      {state?.error && <p role="alert" className="rounded-m3-sm bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.error}</p>}
      <button type="submit" className="btn-primary w-full py-3" disabled={pending}>{pending ? "Checking…" : "Sign in"}</button>
    </form>
  );
}
