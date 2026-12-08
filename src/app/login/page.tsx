import { redirect } from "next/navigation";
import { getDeviceHomeId, getUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { HOME_TYPES } from "@/lib/homes";
import { LoginForm } from "./form";
import { StaffPicker } from "./staff-picker";
import { Logo } from "@/components/logo";
import { ClearOfflinePages } from "@/components/clear-offline-pages";
import { ROLE_SHORT, type Role } from "@/lib/roles";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ pw?: string; idle?: string }> }) {
  if (await getUser()) redirect("/");
  const sp = await searchParams;
  const deviceHomeId = await getDeviceHomeId();
  const home = deviceHomeId ? await db.home.findUnique({ where: { id: deviceHomeId } }) : null;
  const staff = home
    ? await db.user.findMany({
        where: { active: true, role: { not: "VIEWER" }, homes: { some: { homeId: home.id } } },
        orderBy: { name: "asc" },
        select: { id: true, name: true, initials: true, role: true, pinHash: true, lockedUntil: true },
      })
    : [];
  const usePicker = home && staff.length > 0 && !sp.pw;
  const now = new Date();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
      <ClearOfflinePages />
      <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-brand-100/60 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -right-32 h-[30rem] w-[30rem] rounded-full bg-clay-100/70 blur-3xl" />
      <div className={`relative w-full ${usePicker ? "max-w-3xl" : "max-w-sm"} animate-rise`}>
        <div className="mb-8 flex flex-col items-center gap-2 text-center">
          <Logo large />
          {home ? (
            <div className="text-sm text-slate-600">
              <span className="font-bold text-slate-800">{home.name}</span> · {HOME_TYPES[home.type]?.short}
            </div>
          ) : (
            <div className="text-sm text-slate-500">Medication records that feel like they were made for the floor.</div>
          )}
        </div>
        {sp.idle && (
          <div className="mb-4 rounded-2xl border border-clay-200 bg-clay-50 px-4 py-3 text-center text-sm text-clay-700">
            You were signed out after a few quiet minutes, to keep records safe. Tap your name to pick up where you left off.
          </div>
        )}
        {usePicker ? (
          <StaffPicker
            staff={staff.map((s) => ({ id: s.id, name: s.name, initials: s.initials, role: ROLE_SHORT[s.role as Role] ?? s.role, hasPin: !!s.pinHash, locked: !!s.lockedUntil && s.lockedUntil > now }))}
          />
        ) : (
          <div className="card p-7">
            <h1 className="mb-1 text-2xl font-semibold">Welcome back</h1>
            <p className="mb-5 text-sm text-slate-500">Sign in with your username and password.</p>
            <LoginForm />
            {home && (
              <a href="/login" className="mt-4 block text-center text-xs font-bold text-brand-700 hover:underline">
                Back to staff picker
              </a>
            )}
          </div>
        )}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-paper/70 p-4 text-xs leading-relaxed text-slate-600">
          <strong className="text-slate-800">Demo:</strong> every password is <code className="rounded bg-slate-100 px-1">demo1234</code> and every PIN is{" "}
          <code className="rounded bg-slate-100 px-1">2580</code>. Try <b>tasha</b> (BHT), <b>marcus</b> (BHT), <b>dana</b> (nurse), or <b>admin</b>. All residents and staff are fictional.
        </div>
      </div>
    </main>
  );
}
