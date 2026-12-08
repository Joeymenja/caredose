"use client";

import { useState } from "react";
import { ActionForm } from "./action-form";
import { WitnessFields } from "./witness-fields";
import { discontinueOrder } from "@/app/(app)/residents/actions";

/** Stop a med, and record what happened to the cards or bottles that are left. */
export function StopOrderForm({ id, onHand, controlled }: { id: string; onHand: number; controlled: boolean }) {
  const [leftover, setLeftover] = useState(onHand > 0 ? "RETURNED" : "KEEP");
  const opts: [string, string][] = [
    ["RETURNED", "Returned to pharmacy"],
    ["DESTROYED", "Destroyed"],
    ["SENT", "Sent with the resident"],
    ["KEEP", "Still in the med room"],
  ];
  return (
    <ActionForm action={discontinueOrder} submitLabel="Stop this med" danger>
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="label" htmlFor="stop-reason">Why, and who ordered it</label>
        <input id="stop-reason" name="reason" className="input" placeholder="e.g. Stopped by Dr. Patel at today's visit" required />
      </div>
      {onHand > 0 && (
        <fieldset>
          <legend className="label">What happens to the {onHand} left?</legend>
          <div className="flex flex-wrap gap-2">
            {opts.map(([v, l]) => (
              <label key={v} className="chip has-[:checked]:chip-on cursor-pointer">
                <input type="radio" name="leftover" value={v} className="sr-only" checked={leftover === v} onChange={() => setLeftover(v)} /> {l}
              </label>
            ))}
          </div>
          {leftover !== "KEEP" && (
            <input name="leftoverNote" className="input mt-2" placeholder={leftover === "SENT" ? "Given to (name and relationship)" : leftover === "DESTROYED" ? "How (e.g. drug disposal pouch)" : "Pharmacy / pickup note (optional)"} required={leftover === "SENT"} />
          )}
          {leftover === "DESTROYED" && controlled && <div className="mt-2"><WitnessFields title="Witness to destruction" /></div>}
          {leftover === "KEEP" && <p className="mt-1 text-xs text-slate-600">It will show as stopped stock on Refills and stock until it&apos;s returned or destroyed.</p>}
        </fieldset>
      )}
      {onHand <= 0 && <input type="hidden" name="leftover" value="KEEP" />}
    </ActionForm>
  );
}
