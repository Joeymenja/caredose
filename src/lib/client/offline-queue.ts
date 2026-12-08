"use client";

import { recordAdministration } from "@/app/(app)/pass/actions";

/**
 * Offline med pass. When the tablet has no connection, a dose is saved on the tablet with the
 * time it happened and sent when the connection comes back. Kept in localStorage so it survives
 * a reload or the browser closing. Each entry carries the signed-in user's id; the server only
 * accepts it while that same person is signed in (otherwise it waits for them).
 */
export type Queued = { id: string; userId: string; label: string; input: Parameters<typeof recordAdministration>[0]; at: string };

const KEY = "caredose.offline.v1";
const listeners = new Set<() => void>();

export function readQueue(): Queued[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}
function write(q: Queued[]) {
  localStorage.setItem(KEY, JSON.stringify(q));
  listeners.forEach((l) => l());
}
export function onQueueChange(fn: () => void) { listeners.add(fn); return () => void listeners.delete(fn); }

function looksOffline(e: unknown) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /fetch|network|Failed to fetch|Load failed|NetworkError/i.test(msg);
}

/** Record a dose now, or keep it on the tablet if there's no connection. */
export async function submitDose(input: Queued["input"], meta: { userId: string; label: string }): Promise<{ ok: boolean; message?: string; error?: string; queued?: boolean }> {
  const at = new Date().toISOString();
  if (typeof navigator !== "undefined" && !navigator.onLine) return enqueue(input, meta, at);
  try {
    const r = await recordAdministration(input);
    return r.ok ? { ok: true, message: r.message } : { ok: false, error: r.error };
  } catch (e) {
    if (looksOffline(e)) return enqueue(input, meta, at);
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

function enqueue(input: Queued["input"], meta: { userId: string; label: string }, at: string) {
  const q = readQueue();
  q.push({ id: crypto.randomUUID(), userId: meta.userId, label: meta.label, input: { ...input, clientRecordedAt: at }, at });
  write(q);
  return { ok: true, queued: true, message: `Saved on this tablet: ${meta.label}. It will sync when the internet is back.` };
}

/** Send everything waiting. Entries that the server rejects are kept with the error, so nothing is lost silently. */
export async function flushQueue(currentUserId: string | null): Promise<{ sent: number; failed: { label: string; error: string }[] }> {
  const q = readQueue();
  if (!q.length || (typeof navigator !== "undefined" && !navigator.onLine)) return { sent: 0, failed: [] };
  const sentIds = new Set<string>();
  const failed: { label: string; error: string }[] = [];
  for (const item of q) {
    if (item.userId !== currentUserId) continue;
    try {
      const r = await recordAdministration(item.input);
      if (r.ok || /already documented/.test(r.error)) sentIds.add(item.id);
      else failed.push({ label: item.label, error: r.error });
    } catch (e) {
      if (looksOffline(e)) break;
      failed.push({ label: item.label, error: e instanceof Error ? e.message : "error" });
    }
  }
  write(readQueue().filter((x) => !sentIds.has(x.id)));
  const sent = sentIds.size;
  return { sent, failed };
}

export function discardQueued(id: string) { write(readQueue().filter((x) => x.id !== id)); }
