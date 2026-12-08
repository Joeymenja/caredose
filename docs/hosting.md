# Running CareDose for real (draft)

The demo runs on SQLite on one computer. For real residents you need the setup below.
Rough cost for one to three houses: **$50–$150 a month** for hosting plus the database.

## 1. Pick a host that signs a BAA

Any company that stores or processes resident health information for you must sign a
**Business Associate Agreement (BAA)** under HIPAA. Options that offer one for small customers:

- **AWS** (App Runner or ECS + RDS Postgres). BAA is self-serve in AWS Artifact.
- **Google Cloud** (Cloud Run + Cloud SQL Postgres). BAA accepted in the console.
- **Microsoft Azure** (App Service + Azure Database for PostgreSQL). BAA is part of the standard terms.
- **Aptible** or **MedStack**: built for health apps, simpler, cost more.

Use only the services each provider lists as covered by its BAA. Popular hobby hosts usually
don't sign one on cheap plans; check before you choose.

## 2. Switch the database to PostgreSQL

1. In `prisma/schema.prisma` change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL` to the managed Postgres connection string (with `sslmode=require`).
3. Run `npx prisma migrate deploy` (create a first migration with `npx prisma migrate dev --name init` on a copy).
4. Never run `npm run db:seed` against the real database: it erases everything.

Turn on: encryption at rest (default on all three clouds), automated daily backups kept at
least 35 days, point-in-time recovery, and a second region copy if offered.

## 3. Settings (environment variables)

| Name | What to set |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `SESSION_SECRET` | 64 random characters (`openssl rand -hex 32`). Also encrypts two-step keys: don't lose or change it casually |
| `FACILITY_TZ` | `America/Phoenix` |
| `FACILITY_NAME` | Shown on printouts |
| `MFA_REQUIRED_ROLES` | Default `ADMIN`. Consider `ADMIN,NURSE,BHP` |
| `RXNAV_URL` | Leave unset (uses the free NLM RxNav API). No resident data is sent, only drug names typed |

Store these in the host's secret manager, not in the code.

## 4. Network and domain

- HTTPS only (the app sends HSTS in production). Use the host's managed certificate.
- Put the app behind the host's web firewall if offered; rate-limit `/login`.
- Remove `allowedDevOrigins` / the Codespaces origins from `next.config.ts` for production.

## 5. Tablets

- One tablet per house, registered in **More > Houses and tablets**. Staff sign in with PIN there.
- Turn on the tablet's screen lock and device encryption (on by default on iPad and modern Android).
- Use a device manager (Google Workspace, Microsoft Intune, Apple Business Essentials) so a lost tablet can be wiped.
- Install CareDose to the home screen ("Add to Home Screen") so it opens full screen and works offline.

## 6. Before the first real resident

- [ ] BAA signed with the host (and with any email/SMS service if added later)
- [ ] Risk analysis reviewed and signed (`docs/risk-analysis.md`)
- [ ] Policies adopted (`docs/policies/`) and staff trained on them
- [ ] Every admin has two-step sign-in turned on
- [ ] Backup restore tested once (restore to a scratch database and open it)
- [ ] Outside security test (penetration test) booked; the proposed HIPAA update expects one yearly
- [ ] Cyber liability insurance in place
- [ ] Downtime MAR printed and in each med room
