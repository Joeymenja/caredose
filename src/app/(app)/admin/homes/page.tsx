import { requireUser, getDeviceHomeId } from "@/lib/auth";
import { db } from "@/lib/db";
import { HOME_TYPES } from "@/lib/homes";
import { PageHeader, Section, Tag, Banner } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { saveHome, registerDevice } from "./actions";
import { Tablet } from "lucide-react";

function HomeFields({ h }: { h?: { id: string; name: string; type: string; licenseNumber: string; address: string; phone: string; beds: number; color: string; active: boolean } }) {
  return (
    <>
      {h && <input type="hidden" name="id" value={h.id} />}
      <div className="sm:col-span-2"><label className="label">Name</label><input name="name" className="input" defaultValue={h?.name} required /></div>
      <div><label className="label">Type</label><select name="type" className="input" defaultValue={h?.type ?? "BHRF"}>{Object.entries(HOME_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
      <div><label className="label">License #</label><input name="licenseNumber" className="input" defaultValue={h?.licenseNumber} /></div>
      <div className="sm:col-span-2"><label className="label">Address</label><input name="address" className="input" defaultValue={h?.address} /></div>
      <div><label className="label">Phone</label><input name="phone" className="input" defaultValue={h?.phone} /></div>
      <div className="grid grid-cols-2 gap-2"><div><label className="label">Beds</label><input name="beds" type="number" min={1} className="input" defaultValue={h?.beds ?? 10} /></div><div><label className="label">Color</label><input name="color" type="color" className="input h-[42px] p-1" defaultValue={h?.color ?? "#2f7358"} /></div></div>
      {h && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={h.active} /> Active</label>}
    </>
  );
}

export default async function Homes() {
  await requireUser("manageUsers");
  const homes = await db.home.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { residents: { where: { status: { not: "DISCHARGED" } } }, staff: true } } } });
  const device = await getDeviceHomeId();
  const deviceHome = homes.find((h) => h.id === device);
  return (
    <>
      <PageHeader eyebrow="Admin" title="Homes & devices" subtitle="Each home has its own residents and staff. A home's shared tablet shows a tap-your-name sign-in with a PIN, so staff can switch in seconds." />
      <div className="mb-6">
        <Banner tone={deviceHome ? "brand" : "sky"}>
          <div className="flex flex-wrap items-center gap-3">
            <Tablet size={18} />
            {deviceHome ? <span>This device is the shared tablet for <b>{deviceHome.name}</b>. Its sign-in screen shows that home&apos;s staff.</span> : <span>This device isn&apos;t registered to a home. Register the med room tablet so staff can sign in with a PIN.</span>}
            {deviceHome && <form action={registerDevice.bind(null, null)} className="ml-auto"><button className="btn-secondary btn-sm">Unregister</button></form>}
          </div>
        </Banner>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {homes.map((h) => (
          <Section key={h.id} title={<span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: h.color }} />{h.name}</span>} action={<Tag>{HOME_TYPES[h.type]?.short}</Tag>}>
            <div className="mb-3 text-xs text-slate-500">{h._count.residents} residents · {h.beds} beds · {h._count.staff} staff</div>
            <ActionForm action={saveHome} submitLabel="Save" className="grid gap-3 sm:grid-cols-2 [&_button]:btn-sm"><HomeFields h={h} /></ActionForm>
            {device !== h.id && <form action={registerDevice.bind(null, h.id)} className="mt-3 border-t border-slate-100 pt-3"><button className="btn-secondary btn-sm"><Tablet size={13} /> Use this device as {h.name}&apos;s tablet</button></form>}
          </Section>
        ))}
        <Section title="Add a home">
          <ActionForm action={saveHome} submitLabel="Create home" className="grid gap-3 sm:grid-cols-2"><HomeFields /></ActionForm>
        </Section>
      </div>
    </>
  );
}
