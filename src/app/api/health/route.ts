import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** For the host's uptime check: is the app up and can it reach the database? No data returned. */
export async function GET() {
  try {
    await db.user.count({ take: 1 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
