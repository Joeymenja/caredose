# CareDose

An original eMAR (electronic medication administration record) for assisted living and memory care, built as a learning project.

> **Demo data only.** Every resident and staff member in the seed data is made up. Don't put real resident information in this app until the "Before real use" list below is done.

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
- **Reports**: missed doses, refusals/holds/late doses, PRN use and effectiveness, and a **printable monthly MAR** grid per resident.
- **Shift notes** for hand-off, flagged Important when needed.
- **Roles**: Administrator, Nurse, Med tech, Read only. Checked on the server in every action.
- **Audit trail** of every sign-in, dose, order change, stock movement and count.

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

Demo logins (password `demo1234`): `admin`, `nina` (nurse), `marco` and `priya` (med techs), `val` (read only).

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

## Next up (V2)

Resident photos, barcode scanning of med packs, treatments (TAR), second-nurse order verification, drug database lookup with allergy/interaction warnings, offline mode, care plans and ADL charting, incident reports, multi-facility.

## Before real use (HIPAA)

- Host on a HIPAA-eligible provider with a signed BAA (e.g. AWS, Azure, GCP) and use PostgreSQL with encryption at rest and backups
- HTTPS only, strong unique `SESSION_SECRET`, password rules, account lockout and automatic sign-out on idle
- Two-factor sign-in for admins and nurses
- Risk assessment, policies, staff training, and a legal review of state eMAR rules for your facility
