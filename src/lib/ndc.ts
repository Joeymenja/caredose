/**
 * Med card / bottle barcodes carry the drug's NDC (National Drug Code).
 *  - UPC-A (12 digits): "3" + 10-digit NDC + check digit
 *  - GS1 DataMatrix / GTIN-14: (01) "003" + 10-digit NDC + check digit, often with lot/expiry after
 * NDCs are written 10 digits on packages but 11 digits (5-4-2) in pharmacy systems; without the
 * dashes we can't know where the padding zero goes, so we compare every possible 11-digit form.
 */
export function ndcFromBarcode(raw: string): string | null {
  const s = raw.replace(/[^\dA-Za-z()\x1d]/g, "");
  const gs1 = s.match(/(?:\(01\)|^01)(\d{14})/);
  if (gs1 && gs1[1].startsWith("003")) return gs1[1].slice(3, 13);
  const d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("3")) return d.slice(1, 11);
  if (d.length === 14 && d.startsWith("003")) return d.slice(3, 13);
  if (d.length === 10 || d.length === 11) return d; // typed or scanned as plain NDC
  return null;
}

/** All 11-digit forms a 10-digit NDC could be (4-4-2, 5-3-2, 5-4-1 padded to 5-4-2). */
export function ndc11Candidates(ndc: string): string[] {
  const d = ndc.replace(/\D/g, "");
  if (d.length === 11) return [d];
  if (d.length !== 10) return [];
  return [`0${d}`, `${d.slice(0, 5)}0${d.slice(5)}`, `${d.slice(0, 9)}0${d.slice(9)}`];
}

export function sameNdc(a: string, b: string) {
  const A = new Set(ndc11Candidates(a));
  return ndc11Candidates(b).some((x) => A.has(x));
}
