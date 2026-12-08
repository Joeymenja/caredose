import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { searchDrugs } from "@/lib/rxnorm";

/** Drug name suggestions for the order form (signed-in staff only). */
export async function GET(req: Request) {
  if (!(await getUser())) return NextResponse.json({ error: "Signed out" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json({ hits: await searchDrugs(q) });
}
