"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";

export type FormState = { error?: string; message?: string } | undefined;

/**
 * A form bound to a server action that returns { error } / { message } or redirects.
 * Submits via onSubmit (not the action prop) so React doesn't clear what was typed when
 * the server returns an error; the form is cleared only after a success message.
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  className = "space-y-4",
  danger = false,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  children: React.ReactNode;
  /** null = the form draws its own submit button (e.g. the last step of a Wizard). */
  submitLabel?: string | null;
  className?: string;
  danger?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.message) ref.current?.reset();
  }, [state]);
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {children}
      {state?.error && <p className="text-sm font-semibold text-rose-600">{state.error}</p>}
      {state?.message && <p className="text-sm font-semibold text-emerald-700">{state.message}</p>}
      {submitLabel !== null && (
        <button className={danger ? "btn-danger" : "btn-primary"} disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
      )}
    </form>
  );
}
