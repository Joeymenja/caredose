import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";

type Topic = { q: string; who: string; steps: React.ReactNode[] };
type Group = { title: string; topics: Topic[] };

const MANAGERS = "Nurse, BHP, admin, or a med coordinator";
const ANYONE = "Anyone trained to assist with meds";

const GROUPS: Group[] = [
  {
    title: "Residents coming and going",
    topics: [
      { q: "Admit a new resident", who: "Nurse, BHP or admin", steps: [<>More, then <b>Residents</b>, then <b>Add resident</b>. Pick their house, fill in allergies, diagnoses, prescriber, pharmacy and how they like to take meds.</>, "Save. CareDose goes straight to entering their meds from the admission med list.", <>Enter each med step by step, with <b>Add another med after this one</b> ticked until the list is done.</>, "A second staff member does the second check on each med."] },
      { q: "Resident goes to the hospital, court or AWOL", who: "Nurse, BHP or admin", steps: [<>Open the resident, then <b>Where they are</b>, then <b>Mark away</b> with the reason.</>, "Their doses stop showing as due. Missed doses while away are recorded as away, not missed.", <>When they&apos;re back, tap <b>Back in building</b>. If they came back with new papers, do <b>Review all meds</b> (below).</>] },
      { q: "Home pass with meds", who: ANYONE, steps: [<>More, then <b>Home passes</b>, then <b>Start a pass</b>. Count each med into the bag with the responsible adult.</>, "When they return, check them back in and count what came back. Anything missing is flagged."] },
      { q: "Discharge a resident", who: "Nurse, BHP or admin", steps: ["Open the resident, then Discharge.", "Count the meds going with them together, enter how many of each, and who they were given to.", "All their orders stop. Their record is kept (6 years by Arizona law) and can be downloaded."] },
    ],
  },
  {
    title: "The med list",
    topics: [
      { q: "Add a new med (new prescription)", who: MANAGERS, steps: [<>Open the resident, scroll to <b>Medications</b>, tap <b>Add a med</b>.</>, "Pick where the order came from (new prescription, pharmacy label, hospital, admission list or phone order) and the Rx number.", "Start typing the drug name and pick it from the list. Fill in strength, dose, times or PRN limits, and what it's for.", "Save. Staff are asked to read the new med before their next pass, and a second staff member checks it against the prescription."] },
      { q: "Take a phone order from the prescriber", who: MANAGERS, steps: ["Add a med and choose Phone order.", "Read the whole order back to the prescriber. CareDose won't save it until you tick that you did.", "Get the prescriber's signature on the order later, per policy."] },
      { q: "Change a dose or time", who: MANAGERS, steps: [<>On the med, tap <b>Change dose or time</b>.</>, "CareDose stops the old order and starts the new one today, so the MAR shows both. The cards on hand carry over.", "Everyone sees \"Changed since you last looked\" and must read it before passing."] },
      { q: "Hold a med for a few days", who: MANAGERS, steps: [<>On the med, tap <b>Hold</b> and give the reason (e.g. &ldquo;hold 3 days per Dr. Patel&rdquo;).</>, "It stops showing as due until you tap Start giving it again."] },
      { q: "Stop (discontinue) a med", who: MANAGERS, steps: [<>On the med, tap <b>Stop</b>. Say why and who ordered it.</>, "Say what happens to the leftover cards: returned to pharmacy, destroyed (controlled meds need a witness), sent with the resident, or still in the med room.", "The count comes off automatically and it's recorded."] },
      { q: "After a psychiatrist visit or hospital discharge", who: MANAGERS, steps: [<>Open the resident and tap <b>Review all meds</b>. Hold the new list next to the screen.</>, "For each med choose: same, hold, or not on the new list (stop). Use Dose changed? for any change.", "Save, then Add a med for anything new. A note goes to everyone in the house."] },
      { q: "Do the second check on a new med", who: "A different staff member", steps: ["New meds show \"Needs second check\" on the catch-up screen, the med list and the med pass.", "Hold the prescription or pharmacy label next to the screen. If everything matches, tap Yes, it matches. If not, tell whoever entered it."] },
    ],
  },
  {
    title: "Passing meds",
    topics: [
      { q: "Pass meds", who: ANYONE, steps: [<>Tap <b>Residents</b>, then the resident.</>, "Check it's them and that each card matches the screen, then tick I checked.", <>Tap <b>Took it</b> on each med, or <b>Took all</b> for the whole cup.</>] },
      { q: "They refused, were asleep, or weren't there", who: ANYONE, steps: ["Tap Didn't take and pick why.", "Pick when to offer it again. Whoever has the tablet then gets a reminder.", "Still refusing on the re-offer? Record it, or tap Don't re-offer with the reason."] },
      { q: "Give a PRN (as needed)", who: ANYONE, steps: ["In the resident's As needed section, tap Give PRN. CareDose stops you if it's too soon or over the daily max.", "Record the reason, what was tried first, and the 0 to 10 rating.", "When the follow-up is due, whoever is on gets a reminder to record whether it helped."] },
      { q: "I made a mistake documenting", who: "The person who documented it (within 12 hours), or a nurse", steps: ["On the entry, tap Entered in error? and give the reason. The original stays visible, crossed out. Then document it correctly."] },
      { q: "A dose was missed or given wrong (med error)", who: ANYONE, steps: ["Tell the person in charge now and call the prescriber.", "More, then Incidents, then Report, type Med error. CareDose records the prescriber notification Arizona requires."] },
      { q: "The internet is down", who: ANYONE, steps: ["Keep passing. Entries are saved on the tablet and sync when it's back.", "If CareDose won't open at all, use the printed Downtime MAR in the med room (More, then Downtime MAR, print daily)."] },
    ],
  },
  {
    title: "Med room",
    topics: [
      { q: "Pharmacy delivery came", who: ANYONE, steps: ["More, then Refills and stock. Find the med and record Received with the count.", "New med in the bag? It has to be added to the med list first (Add a med), with the second check."] },
      { q: "Request a refill", who: ANYONE, steps: ["Low meds show on Refills and stock and on the overview. Tap Request refill so the next person knows it's been called in."] },
      { q: "Handing off the med keys", who: ANYONE, steps: ["Tap Med keys. Count each controlled med together and type what you see (the expected number is hidden).", "Both sign. The person taking the keys is shown at the top of every screen until the next count."] },
      { q: "A pill was dropped or refused and has to be destroyed", who: ANYONE, steps: ["Refills and stock, then the med, then Wasted, with the reason. Controlled meds need a witness."] },
    ],
  },
  {
    title: "Paperwork and the house",
    topics: [
      { q: "Put a signed consent or prescription in a resident's file", who: ANYONE, steps: ["Open the resident, then Documents, then Upload a document.", "On a tablet, take a photo of the paper, or pick a PDF. Choose what it is and add the expiry date if it has one.", "The file checklist at the top shows what's still missing (consent, agreement, ID, insurance)."] },
      { q: "Message another staff member", who: ANYONE, steps: ["Tap Messages on the left, then New message.", "Pick who it's for, and the resident if it's about someone. Messages stay inside CareDose."] },
      { q: "Add an appointment or outing", who: ANYONE, steps: ["More, then Calendar, then Add to calendar.", "Pick Appointment and the resident, the time, where, and who drives. It shows on that resident's med pass that day so their meds get planned around it."] },
      { q: "Fill out a house form (room check, fridge temps, fire drill)", who: ANYONE, steps: ["More, then Forms, then Fill out on the form.", "Answer each question and tap File it. It's saved under your name with the time, and prints like the paper version."] },
      { q: "Turn our paper form into a CareDose form", who: "Nurse, BHP or admin", steps: ["More, then Forms, then Build a form.", "Type each question in the same order as the paper, and pick the answer type (yes/no, pick one, checklist, number, date, signature).", "Save. Staff can fill it out right away."] },
      { q: "Put staff on the schedule", who: "Nurse, BHP or admin", steps: ["More, then Staff schedule, then Schedule someone.", "Pick the person, the day and a common shift, or type the times. An end time earlier than the start means an overnight. Repeat it for the week if you like.", "The schedule is for staffing only. Anyone signed in can still pass meds."] },
      { q: "Keep a staff member's CPR card or fingerprint clearance on file", who: "Admin", steps: ["More, then Staff, then Staff file next to their name.", "Upload the card with its expiry date. Expiring papers show under Documents."] },
    ],
  },
];

export default async function HelpPage() {
  await requireUser();
  return (
    <>
      <PageHeader eyebrow="Help" title="How do I…?" subtitle="Every everyday job in a BHRF med room, step by step. Who can do each one is listed under it." />
      <nav className="mb-6 flex flex-wrap gap-2">
        {GROUPS.map((g) => <a key={g.title} href={`#${slug(g.title)}`} className="chip">{g.title}</a>)}
      </nav>
      <div className="space-y-8">
        {GROUPS.map((g) => (
          <section key={g.title} id={slug(g.title)}>
            <h2 className="mb-3 text-xl">{g.title}</h2>
            <div className="card divide-y divide-slate-200/70 p-0">
              {g.topics.map((t) => (
                <details key={t.q} className="group px-5 py-4">
                  <summary className="cursor-pointer list-none text-base font-medium text-slate-900 marker:hidden">
                    <span className="mr-2 inline-block text-brand-700 transition group-open:rotate-90">›</span>{t.q}
                  </summary>
                  <div className="mt-2 pl-5">
                    <div className="mb-2 text-xs text-slate-600">Who: {t.who}</div>
                    <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-800">{t.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-8 text-sm text-slate-600">Policies behind these steps are in the facility&apos;s medication policy. Questions about the app: ask your administrator. <Link href="/more" className="underline">Back to More</Link></p>
    </>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");
