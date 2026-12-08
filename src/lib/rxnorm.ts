import "server-only";

/**
 * Drug lookup from RxNorm, the free U.S. National Library of Medicine drug vocabulary (RxNav API).
 * Used for: picking the exact drug when entering an order, and warning about duplicate therapy
 * (two active orders with the same ingredient). RxNav's interaction API was retired in 2024, so
 * interaction checking needs a licensed database (First Databank, Medi-Span) later.
 * Every call fails soft: if RxNav can't be reached, staff type the name as before.
 */
const BASE = process.env.RXNAV_URL ?? "https://rxnav.nlm.nih.gov/REST";
const cache = new Map<string, { at: number; value: unknown }>();
const DAY = 86400000;

async function getJson<T>(path: string): Promise<T | null> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < DAY) return hit.value as T;
  try {
    const res = await fetch(BASE + path, { signal: AbortSignal.timeout(3500), headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const value = (await res.json()) as T;
    cache.set(path, { at: Date.now(), value });
    return value;
  } catch {
    return null;
  }
}

export type DrugHit = { rxcui: string; name: string };

/** Clinical and branded drug names (e.g. "sertraline 100 MG Oral Tablet") matching what was typed. */
export async function searchDrugs(q: string): Promise<DrugHit[]> {
  const term = q.trim();
  if (term.length < 3) return [];
  type R = { drugGroup?: { conceptGroup?: { tty: string; conceptProperties?: { rxcui: string; name: string }[] }[] } };
  const r = await getJson<R>(`/drugs.json?name=${encodeURIComponent(term)}`);
  const hits = (r?.drugGroup?.conceptGroup ?? [])
    .filter((g) => g.tty === "SCD" || g.tty === "SBD")
    .flatMap((g) => g.conceptProperties ?? [])
    .map((c) => ({ rxcui: c.rxcui, name: c.name }));
  if (hits.length) return hits.slice(0, 12);
  // Misspelled? Ask RxNorm for the closest names.
  type A = { approximateGroup?: { candidate?: { rxcui: string; name?: string }[] } };
  const a = await getJson<A>(`/approximateTerm.json?term=${encodeURIComponent(term)}&maxEntries=8&option=1`);
  const seen = new Set<string>();
  return (a?.approximateGroup?.candidate ?? []).filter((c) => c.name && !seen.has(c.rxcui) && seen.add(c.rxcui)).map((c) => ({ rxcui: c.rxcui, name: c.name! }));
}

/** Active ingredients of a drug concept, e.g. 312940 -> ["sertraline"]. */
export async function ingredientsOf(rxcui: string): Promise<string[]> {
  type R = { relatedGroup?: { conceptGroup?: { tty: string; conceptProperties?: { name: string }[] }[] } };
  const r = await getJson<R>(`/rxcui/${encodeURIComponent(rxcui)}/related.json?tty=IN+MIN`);
  return (r?.relatedGroup?.conceptGroup ?? []).flatMap((g) => (g.conceptProperties ?? []).map((c) => c.name.toLowerCase()));
}

/** Other active orders for the same resident that share an ingredient with this drug. */
export async function duplicateTherapy(rxcui: string, others: { rxcui: string | null; drugName: string }[]) {
  const mine = new Set(await ingredientsOf(rxcui));
  if (!mine.size) return [];
  const dups: string[] = [];
  for (const o of others) {
    const theirs = o.rxcui ? await ingredientsOf(o.rxcui) : [o.drugName.toLowerCase().split(/[ (]/)[0]];
    if (theirs.some((i) => mine.has(i))) dups.push(o.drugName);
  }
  return dups;
}
