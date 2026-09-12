# ShiftHuế — Local UI Audit Dataset

Date: 2026-09-12

## Purpose

This dataset exists only for Phase E UI/UX + Vietnamese copy auditing. It gives repeatable Worker, Business, Trust, and Admin states without repopulating the cleaned remote beta environment.

**Local-only rule:** never copy `supabase/fixtures/ui-audit.sql` into migrations and never point the QA runners at a linked/remote database. Both runners validate that Supabase API and DB hosts are loopback addresses before doing anything.

## Start from a clean local environment

Docker Desktop must be running.

```bash
supabase start
supabase db reset
npm run qa:seed
npm run qa:dev
```

`qa:dev` starts Vite with the local Supabase URL/key in the child process only. It does not rewrite `.env`. If port 5173 is busy, Vite may choose the next free port.

For normal Phase E work, reseed with only:

```bash
npm run qa:seed
```

The fixture is idempotent and recreates only its own marketplace/trust rows. Avoid `supabase db reset` after enrolling local Admin MFA unless you are willing to enroll MFA again.

## QA accounts

All five accounts use the same local-only password:

`ShiftHue-QA-2026!`

| Persona | Email | Phone state | Main use |
| --- | --- | --- | --- |
| Worker | `qa.worker@shifthue.local` | Verified | Feed, booking lifecycle, attendance, reliability, review/report |
| Worker chưa xác minh | `qa.worker-unverified@shifthue.local` | Not verified | Phone gate / blocked-action copy |
| Owner | `qa.owner@shifthue.local` | Verified | Business onboarding, team, verification states, shift management |
| Manager | `qa.manager@shifthue.local` | Verified | Manager permissions and restricted Owner actions |
| Admin | `qa.admin@shifthue.local` | Verified | Admin verification queue/detail |

The Admin role is seeded, but TOTP/MFA is intentionally not faked. Enroll a local authenticator manually when E4 needs to exercise the real AAL2 gate.

## Seeded Business verification states

The Owner sees five QA Businesses:

- `QA · An Cựu Coffee` — verified;
- `QA · Nhà Hàng Vỹ Dạ` — pending;
- `QA · Tiệm Bánh Đông Ba` — needs more information;
- `QA · Sông Hương Event` — under review;
- `QA · Bếp Nhỏ Kim Long` — revoked.

Every verification case has a current submission and the four review checks. The dataset also includes an open critical flag, a resolved warning flag, audit events, and fake evidence metadata paths.

Evidence metadata intentionally points to non-existent local QA paths. Basic list/detail/copy states work without real documents. If E4 needs signed preview behavior, upload one harmless local dummy document separately; do not add real verification documents to the fixture.

## Seeded Worker / shift states

The verified QA Business has 12 shifts covering:

- draft;
- open with capacity;
- filled;
- starting within the check-in window;
- in progress / checked in;
- completed recently;
- completed beyond the 72-hour review-edit window;
- Business-cancelled;
- Worker late cancellation;
- no-show.

Bookings cover `booked`, `confirmed`, `checked_in`, `completed`, `cancelled`, and `no_show`. Worker reliability is intentionally non-zero for visual/copy review.

Trust data includes all three review sentiments (`good`, `okay`, `problem`) and one Worker `deposit_request` report. Team data includes Owner + Manager memberships plus one pending and one expired Manager invite.

## Reseed behavior

`npm run qa:seed`:

1. verifies `supabase status` points to loopback API + DB hosts;
2. resolves the Docker Postgres container via the current Supabase project label;
3. pipes the fixture to `psql` inside that local container with `ON_ERROR_STOP=1`;
4. upserts the five QA Auth identities/profiles;
5. removes and recreates only fixed QA marketplace/trust rows in one transaction.

It has no `--linked` command path and uses no production project ref or service-role credential.

## Verified E0 smoke

During E0 implementation:

- fresh local migration replay completed through the public-beta cleanup migration;
- first `qa:seed` completed successfully;
- second `qa:seed` completed successfully with identical fixture counts;
- local counts were 5 QA Auth users, 5 Businesses, 12 shifts, 9 bookings, 3 reviews, 1 report, and 5 verification cases;
- all five verification statuses were present exactly once;
- all required shift/booking states, pending/expired invites, all three review sentiments, and `deposit_request` were present;
- all QA password hashes matched the documented local password;
- four personas had verified phones and the dedicated unverified Worker had `phone_confirmed_at = null`;
- five email-provider Auth identity rows existed;
- `npm run qa:dev` successfully started Vite against local Supabase.

Direct HTTP password-login automation was not executed by the coding harness because credential-flow shell commands are blocked by its safety layer. The first E1 manual checkpoint should sign in with `qa.worker@shifthue.local` and `qa.owner@shifthue.local`; if either fails, stop E1 and repair the local Auth fixture before auditing UI.

## Remote invariant

The linked beta project must remain free of QA fixture data while Phase E uses this fixture. E0 final verification requires zero QA Auth IDs, QA Businesses, QA shifts, QA analytics rows, and zero live Businesses/shifts/bookings/verification cases. Legitimate post-cleanup `feed_viewed` analytics may accumulate from normal app usage and are not deleted merely to preserve a zero count.
