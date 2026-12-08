"use client";

import { useTransition } from "react";
import { pickHouse } from "@/app/(app)/shell-actions";

export function HousePickButton({ homeId, className, children }: { homeId: string; className: string; children: React.ReactNode }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className={`${className} ${pending ? "opacity-60" : ""}`} disabled={pending} onClick={() => start(() => pickHouse(homeId))}>
      {children}
    </button>
  );
}
