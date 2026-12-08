import { requireUser, getDeviceHomeId } from "@/lib/auth";
import { homesFor, getActiveHome, HOME_TYPES } from "@/lib/homes";
import { getPassBoard } from "@/lib/queries";
import { lockAndSwitch } from "@/app/login/actions";
import { Logo } from "@/components/logo";
import { can } from "@/lib/roles";
import { HousePickButton } from "./pick-button";

/** Right after sign-in: "Which house are you in?" Residents belong to a house from intake. */
export default async function Houses() {
  const user = await requireUser();
  const homes = await homesFor(user);
  const active = await getActiveHome(user);
  const device = await getDeviceHomeId();
  const boards = await Promise.all(homes.map((h) => getPassBoard(h.id)));

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10 md:px-10">
      <div className="mb-10 flex items-center justify-between"><Logo /><form action={lockAndSwitch.bind(null, "switch")}><button className="btn-text">Not {user.name.split(" ")[0]}? Sign out</button></form></div>
      <div className="mb-8 flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-clay-100 text-lg font-bold text-clay-700">{user.initials}</span>
        <div>
          <h1 className="text-[32px] leading-10 font-normal">Which house are you in, {user.name.split(" ")[0]}?</h1>
          <p className="text-slate-700">You only see houses you&apos;re assigned to. Residents belong to a house from intake.</p>
        </div>
      </div>
      {homes.length === 0 && (can(user.role, "manageUsers") ? (
        <div className="rounded-m3-lg bg-brand-50 p-5 text-brand-900">
          <div className="text-lg">Welcome to CareDose. Start by adding your first house.</div>
          <p className="mt-1 text-sm">Then add your staff, register each house&apos;s tablet, and admit residents.</p>
          <a href="/admin/homes" className="btn-primary mt-3">Add a house</a>
        </div>
      ) : <div className="rounded-m3-lg bg-clay-50 p-5 text-clay-700">You aren&apos;t assigned to a house yet. Ask an administrator to add you to one.</div>)}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {homes.map((h, i) => {
          const b = boards[i];
          const people = b.rows.length;
          const away = b.rows.filter((r) => r.resident.status === "AWAY").length;
          const due = b.totals.due + b.totals.late;
          const here = h.id === (device ?? active?.id);
          return (
            <HousePickButton key={h.id} homeId={h.id} className={`flex flex-col gap-3 rounded-m3-xl p-6 text-left transition hover:shadow-lift ${here ? "bg-brand-50 ring-2 ring-brand-600" : "bg-slate-100"}`}>
              <span className="flex items-center gap-2">
                <span className="rounded-m3-sm bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-900">{HOME_TYPES[h.type]?.short ?? h.type}</span>
                {here && <span className="text-xs font-semibold text-brand-800">{device === h.id ? "This tablet's house" : "Last time you were here"}</span>}
              </span>
              <span className="text-[22px] leading-7 font-normal">{h.name}</span>
              {h.address && <span className="text-sm text-slate-700">{h.address}</span>}
              <span className="mt-1 border-t border-slate-300 pt-3 text-sm">
                {people} resident{people === 1 ? "" : "s"}{away ? ` · ${away} away` : ""}
                <span className={`mt-1 block font-semibold ${due ? "text-clay-700" : "text-brand-800"}`}>{due ? `${due} med${due === 1 ? "" : "s"} due now` : "Nothing due right now"}</span>
              </span>
            </HousePickButton>
          );
        })}
      </div>
    </main>
  );
}
