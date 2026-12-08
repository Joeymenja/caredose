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

## 2. Database: PostgreSQL

Local development stays on SQLite. Production uses PostgreSQL through a second schema file,
`prisma/postgres/schema.prisma`, generated from the main one (`npm run db:pg:schema`), with
migrations in `prisma/postgres/migrations`. CI fails if the two drift apart.

- Create a managed Postgres 16 database and a user that owns only that database.
- Set `DATABASE_URL` to its connection string with `?sslmode=require`.
- Turn on encryption at rest (default on AWS, Google Cloud and Azure), automated daily backups
  kept at least 35 days, and point-in-time recovery.
- Never run `npm run db:seed` against it: the seed erases everything.
- Changing the schema later: edit `prisma/schema.prisma`, then `npm run db:pg:migrate:new -- --name what-changed`
  against a scratch Postgres, commit the new migration. The container applies it on its next start.

## 2b. Run it (Docker)

The `Dockerfile` builds a small production image. On start it applies pending migrations, then serves on port 3000.

```
docker build -t caredose .
docker run -p 3000:3000 -e DATABASE_URL=... -e SESSION_SECRET=... -e FACILITY_NAME="..." caredose
```

Point the host's health check at `/api/health` (returns `{"ok":true}` when the app can reach the database).

**First sign-in on an empty database:** create the first administrator from the container:

```
docker exec -it <container> node scripts/create-admin.mjs jsmith "Jane Smith"
```

It prints a one-time password. Sign in, change it, turn on two-step sign-in, then add houses,
staff and tablets in the app.

## 2c. Backups: prove you can restore

Once a month (and before go-live): restore the latest backup to a new scratch database, point a
test copy of CareDose at it, sign in and open a resident's MAR. Write down the date and who did it.
A backup that has never been restored doesn't count.

Before any big upgrade, also take a manual dump: `pg_dump --format=custom "$DATABASE_URL" > caredose-YYYY-MM-DD.dump`
and keep it encrypted.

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
- [ ] Backup restore tested once (section 2c)
- [ ] Health check pointed at `/api/health` with alerts to the administrator's phone
- [ ] Outside security test (penetration test) booked; the proposed HIPAA update expects one yearly
- [ ] Cyber liability insurance in place
- [ ] Downtime MAR printed and in each med room
