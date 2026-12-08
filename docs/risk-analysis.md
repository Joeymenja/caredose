# HIPAA security risk analysis: CareDose (draft)

Required by 45 CFR 164.308(a)(1)(ii)(A). Review yearly and after any big change.
Likelihood and impact: Low / Medium / High. "Done" = built into CareDose now. "Facility" = the facility must do it.

| # | Risk | Likelihood | Impact | What reduces it | Who |
|---|------|-----------|--------|-----------------|-----|
| 1 | Someone uses another person's sign-in on the shared tablet | High | Medium | Personal PIN per staff member; tablet locks after 15 min idle; "Lock" button; every entry carries the signer's name and credentials | Done |
| 2 | Password guessed or stolen | Medium | High | Lockout after 5 tries for 15 min; passwords 10+ characters; two-step sign-in, required for admins | Done (facility: require for more roles) |
| 3 | Lost or stolen tablet | Medium | High | Sessions expire; offline copies of screens wiped at sign-in screen; device encryption and remote wipe | Facility (device manager) |
| 4 | Records changed or deleted to hide an error | Low | High | No deletes: corrections keep the original with a reason; full audit trail of every change; server sets the time | Done |
| 5 | Internet outage stops the med pass | Medium | High | Offline med pass saves on the tablet and syncs; 72-hour downtime MAR printout | Done (facility: print daily) |
| 6 | Server or database lost | Low | High | Managed Postgres with daily backups and point-in-time restore; tested restore | Facility (host setup) |
| 7 | Staff see residents in houses they don't work in | Medium | Medium | Per-house access; every resident page checks access | Done |
| 8 | Former employee still has access | Medium | High | Deactivate account in Staff (immediate); quarterly access review | Facility |
| 9 | Data intercepted in transit | Low | High | HTTPS only with HSTS | Done (with proper hosting) |
| 10 | Web attacks (clickjacking, session theft) | Low | High | Frame blocking, no-sniff, same-site cookies, httpOnly sessions, no caching of pages | Done |
| 11 | Wrong med given | Medium | High | One-tap safety check, pill appearance, barcode check, allergy and high-alert banners, med-change gate | Done |
| 12 | Vendor (host) breach | Low | High | BAA; encryption at rest; least-privilege database user | Facility |
| 13 | Records destroyed too early | Low | Medium | App never deletes; Record keeping page shows keep-until date (A.R.S. 12-2297) | Done |
| 14 | Exported files leak | Medium | High | Export limited to managers; every export audited; policy on where exports may be stored | Done + facility policy |

## Not yet covered (plan)

- Outside penetration test before go-live and yearly.
- Database-level encryption of specific fields beyond disk encryption (not required, consider later).
- Single sign-on for larger customers.
- Automated alert to the admin on repeated failed sign-ins.

Prepared by: ______________  Approved by (Security Officer): ______________  Date: ________
