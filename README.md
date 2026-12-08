# CareDose

An original eMAR (electronic medication administration record) built for group homes, starting with Arizona behavioral health residential facilities (BHRFs), where behavioral health techs assist residents with self-administration. Also supports assisted living homes.

> **Demo data only.** Every resident and staff member in the seed data is made up. Don't put real resident information in this app until the "Before real use" list below is done.

## What's new: floor redesign (Dec 2026)

Rebuilt around how a BHT actually works a house, on Google's open Material 3 design system with our own warm palette.

- **Pick your house** after signing in, then a **catch-up screen**: what changed since *you* were last here (order changes to read, missed doses, PRNs waiting on a check, refusals to re-offer, who has the med keys, passes, incidents, notes).
- **Med pass:** one safety check per resident ("I checked it's Jaylen"), then **Took it / Didn't take** on each med. Didn't take asks why in plain words and offers a **re-offer reminder** (15 min, 30 min, 1 hour) that shows up for whoever has the tablet then. "Took all" for the whole cup. Pill appearance and "how they like to take meds" on screen.
- **Works without internet:** doses are saved on the tablet with the real time and sync when the connection is back. Cached screens are wiped at the sign-in screen.
- **Med keys:** whoever takes the keys does a blind controlled count with the person handing off; the top bar always shows who has them.
- **Barcode check:** scan a med card (tablet camera or handheld scanner) and CareDose says whether it's on the resident's list. Demo: on Derek, Jaylen or Mari, type `9999910001` (Derek's sertraline) to see a match or a warning.
- **Drug lookup** from RxNorm (free NLM database) when entering orders.
- **Two-step sign-in** with any authenticator app (required for admins), security headers, no caching of pages.
- **Full record download** per resident (audited) and a **Record keeping** page (Arizona's 6-year rule).
- **Downtime MAR:** print the next 72 hours for the med room binder.
- **Drafts in [`docs/`](docs/README.md):** hosting guide, HIPAA risk analysis, floor policies, downtime procedure.

## BHRF edition

- **Warm, paper-MAR design**: off-white paper, soft cards, initials in "ink", Fraunces + Nunito type
- **Shared-tablet sign-in**: register a tablet to a home once, then staff tap their name and enter a 4-6 digit PIN. Auto sign-out after 15 idle minutes (with a 60-second warning), "Sign off & switch user", and lockout after 5 wrong tries
- **Multiple homes** with home types (BHRF, assisted living, DDD group home, sober living). Staff only see the homes they're assigned to; wording adapts (residents/clients, Taken/Given)
- **No shifts**: everything is time based (morning, evening, overnight), so anyone can sign in at any time
- **Assisted self-administration**: five-rights check, "I watched them take it", resident self-admin level, 0-10 PRN rating before and after
- **Med change acknowledgement**: new or changed orders must be read and acknowledged before the dose can be signed
- **Long-acting injections** tracker with countdowns, site rotation and history
- **Home passes**: suggested dose counts for the time away, meds sent and returned, witness for controlled meds, mismatch notes
- **High-alert meds** (clozapine, lithium, MAT, insulin, blood thinners) with watch-out banners
- **Psychiatrist report**: adherence, refusals, PRN before/after averages, injections, weight, incidents and staff notes for the visit
- **Med errors** routed to the prescriber (R9-10-718): can't close until the prescriber was notified and their response is recorded
- **Training gate**: BHTs and med techs need current medication-assistance training to sign doses; training matrix with expiry tracking
- **Survey binder**: readiness checks and printable records for a state survey

## What it does (MVP)

- **Med pass**: per-resident list of today's doses (plus the last 8 hours of yesterday for night shift), color coded Upcoming / Due / Late / Given. Doses count as on time within ±60 minutes.
  - Give, Refused, Hold, Resident away, Med unavailable, each with a reason
  - Required vitals before certain meds (BP, pulse, blood sugar, pain, temp, SpO2), and **hold parameters** that block the dose (e.g. hold if pulse < 60)
  - Late doses need a note; doses more than 60 minutes early are blocked
  - **PRN** doses with a reason, minimum interval and 24-hour max, and a required effectiveness follow-up
  - "Entered in error" strike-outs. Nothing is deleted.
- **Residents**: admit, edit, mark away / back, discharge (stops all orders). Allergies and code status are shown on every pass screen.
- **Orders**: scheduled or PRN, times, indication, instructions, prescriber, start/stop dates, hold/resume/discontinue. Changing an order discontinues the old one and starts a new one, so the MAR shows both.
- **Controlled substances**: running count sheet per med, waste/return/correction with a **witness who signs in with their own password**, blind end-of-shift count with discrepancy alerts.
- **Refills & stock**: stock goes down with every dose; low-stock alerts, refill requested, receive deliveries.
- **Printouts**: one-page current medication list (for ER and doctor visits, with "last given" times) and a resident face sheet
- **Reports**: missed doses, refusals/holds/late doses, PRN use and effectiveness, and a **printable monthly MAR** grid per resident.
- **Shift notes** for hand-off, flagged Important when needed.
- **Roles**: Administrator, Nurse, Med tech, Read only. Checked on the server in every action.
- **Audit trail** of every sign-in, dose, order change, stock movement and count.

### Care and charting (phase 2)

- **Resident photos** (taken or uploaded, resized in the browser) shown on every pass and charting screen
- **Treatments (TAR)**: wound care, stockings, eye drops and so on, documented on the pass like meds, with their own printable TAR
- **Vitals and weight log** with trend lines; vitals taken at med pass flow into it automatically
- **Care needs assessments** (12 scored domains) that set a care level 1-5 and build the care plan; quarterly review reminders
- **Care plan** lines with interventions, frequency and shifts, editable by nurses
- **ADL charting** per shift from the care plan, with assist level and refusals
- **Incident reports** (falls, elopement, med errors, skin and more) with physician/family notification, follow-up notes and nurse sign-off; repeat-fall flag

## Try it in your browser (no install)

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Joeymenja/caredose)

Click the button, then **Create codespace**. Setup runs by itself (about 2-3 minutes) and the app opens in a new tab. If it doesn't, open the **Ports** tab and click the globe icon next to port 3000.

## Run it locally

Needs Node.js 20+.

```bash
npm install
cp .env.example .env      # then edit SESSION_SECRET and FACILITY_TZ
npm run db:setup          # creates the SQLite database and loads demo data
npm run dev               # open http://localhost:3000
```

Demo logins: password `demo1234`, or PIN `2580` on a registered tablet.

- `admin` (administrator), `dana` (nurse), `jordan` (BHP)
- `tasha`, `marcus`, `luis` (BHTs), `kim` (BHT whose med training expired, so she can't sign doses), `sam` (no PIN yet)
- `marco`, `priya` (med techs at the assisted living home), `val` (read only)

**Shared tablet setup:** sign in as `admin`, go to **Homes & devices**, and click **Register this device** for a home. After that the sign-in screen shows that home's staff and asks for a PIN.

Reset the demo data at any time with `npm run db:seed`.

## Stack

Next.js 16 (App Router, server actions) · TypeScript · Tailwind CSS 4 · Prisma 6 · SQLite for development (switch the provider in `prisma/schema.prisma` to `postgresql` for a real deployment) · signed-cookie sessions with bcrypt passwords.

Key files:

- `prisma/schema.prisma`: data model
- `src/lib/schedule.ts`: pass window, slot states, PRN and hold rules
- `src/lib/queries.ts`: pass board and per-resident pass data
- `src/app/(app)/pass/actions.ts`: documenting doses (all the safety checks live here)
- `src/app/(app)/inventory/actions.ts`: stock, waste and shift counts
- `src/lib/roles.ts`: who can do what

## Next up

Family and provider portals, secure messaging, e-consents, document storage, activities calendar, then billing and operations (invoices, charge capture, personal funds, scheduling, CRM, work orders). Also: second-nurse order verification, licensed drug database for allergy and interaction warnings, pharmacy order feed (HL7/NCPDP).

## Before real use (HIPAA)

- Host on a HIPAA-eligible provider with a signed BAA (e.g. AWS, Azure, GCP) and use PostgreSQL with encryption at rest and backups
- HTTPS only, strong unique `SESSION_SECRET`, password rules, account lockout and automatic sign-out on idle
- Two-step sign-in is built; decide which roles must use it (`MFA_REQUIRED_ROLES`)
- Review and adopt the drafts in [`docs/`](docs/README.md): risk analysis, policies, downtime procedure; get a legal review
