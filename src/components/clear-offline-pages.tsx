"use client";

import { useEffect } from "react";

/** On the sign-in screen: wipe cached resident screens so the next person can't see them offline. */
export function ClearOfflinePages() {
  useEffect(() => {
    navigator.serviceWorker?.controller?.postMessage("clear-pages");
    caches?.delete("caredose-pages").catch(() => {});
  }, []);
  return null;
}
