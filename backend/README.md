# AURA backend

Express 5 + Prisma 6 on PostgreSQL (Supabase). This is the organiser and admin-approval
backend described in `docs/AURA-Backend-Architecture.pdf`.

## Run it

```bash
cd backend
npm install
npx prisma migrate deploy      # apply migrations to the database in DATABASE_URL / DIRECT_URL
npm run dev                    # API on :5000; in development it also runs the background jobs
npm run worker                 # production: jobs in their own process (set RUN_JOBS=off on the API)
npm run create-admin           # make ADMIN_EMAIL a super admin
```

Configuration is read from `backend/.env`, then the repository's root `.env`. See `.env.example`.

## Test it

The tests use a real PostgreSQL, because the design relies on its constraints, row locks and
partial unique indexes. They expect a local server and recreate a database called `aura_test`
(the script refuses anything that is not a local `*_test` database).

```bash
TEST_DATABASE_URL=postgresql://postgres:pw@127.0.0.1:54329/aura_test npm test
```

No PostgreSQL installed? The `embedded-postgres` dev dependency ships binaries:
`node_modules/@embedded-postgres/<platform>/native/bin/initdb -D <dir> -U postgres`, then
`postgres -D <dir> -p 54329`.

## Layout

| Path | What it holds |
| --- | --- |
| `src/app.ts`, `server.ts`, `worker.ts` | The Express app (no listen, used by tests), the HTTP server, the job worker |
| `src/config` | Validated environment, Prisma client |
| `src/lib` | Errors and response envelope, audit log, outbox, encryption, settings, Indian ID formats, image sniffing |
| `src/middleware` | Request IDs, authentication and admin roles, rate limits, error handler |
| `src/modules/auth` | Register, login with lockout, rotating refresh cookie, logout everywhere, email verification, password reset |
| `src/modules/organisations` | Organisations, KYC documents, bank accounts (encrypted), team and invites, the organiser permission matrix |
| `src/modules/venues` | Venues, halls, versioned seat maps |
| `src/modules/events` | Events, revisions and their diff, showtimes and ticket tiers, submission checks, pause, cancellation |
| `src/modules/approvals` | The approval engine: one queue for every reviewable subject, claims, decisions, two-person rule, auto-approval |
| `src/modules/admin` | The admin API: queue, review workspace, organisations, events, users, settings, audit log |
| `src/modules/media` | Uploads with content checks; private files for KYC |
| `src/modules/notifications` | Outbox delivery (email and in-app) and the notification inbox |
| `src/jobs` | Scheduled jobs: outbox, publishing, sales windows, review SLAs, clean-up |
| `src/routes` | The original `/api/auth` and `/api/admin` routes, kept for the current frontend |

## API

Everything new is under `/api/v1`. Responses are `{ success: true, data, meta? }` or
`{ success: false, error: { code, message, details, requestId } }`. Updates take `If-Match: <version>`.
State changes are actions (`/submit`, `/decision`, `/cancel-request`); there is no writable status.

- Auth: `POST /auth/register | login | refresh | logout | logout-all | verify-email | resend-verification | password/forgot | password/reset`, `GET /auth/me`
- Organiser: `/organisations`, `/organisations/:orgId` (+ `/submit`, `/withdraw`, `/documents`, `/payout-accounts`, `/members`, `/invites`, `/approvals`), `/invites/:token/accept`
- Places: `/organisations/:orgId/venues`, `/venues/:id` (+ `/submit`, `/halls`), `/halls/:id/seat-maps`, `/seat-maps/:id` (+ `/submit`)
- Events: `/organisations/:orgId/events`, `/events/:id` (+ `/revisions`, `/revisions/:revId/submit | withdraw | diff`, `/performances`, `/performances/submit`, `/pause`, `/resume`, `/cancel-request`), `/performances/:id`
- Media: `POST /media/uploads`, `PUT /media/:id/content`, `GET /media/:id[/content]`
- Admin: `/admin/dashboard`, `/admin/approvals[/:id/claim | release | assign | comments | decision]`, `/admin/organisations[/:id/suspend | reinstate | commercials]`, `/admin/kyc-documents/:id/verify | reject`, `/admin/events[/:id/suspend | unsuspend]`, `/admin/users/:id`, `/admin/settings`, `/admin/audit-log`
- Inbox: `GET /me/notifications`, `POST /me/notifications/:id/read | read-all`

## Built so far, and next

Built: phases 0-2 of the plan (foundations, organisers and the approval engine, venues and
listings), with 35 integration tests against PostgreSQL.

Next: the public catalogue API and switching `cinemaApi` over to it (phase 3); holds, orders,
Razorpay and tickets (phase 4); the ledger and payouts (phase 5); the organiser portal and
admin review screens in the frontend; MFA for admins and organiser owners; a cloud storage
driver and virus scanning for uploads.
