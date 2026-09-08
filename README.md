# ShiftHuế

> **Rảnh ca nào, làm ca đó.**

Foundation repository for the ShiftHuế MVP: a hyperlocal short-shift marketplace for F&B/event work in Huế.

## Current checkpoint

Foundation base: `v0.1.0-foundation` (`93f768c`)

Current working slice: **Supabase Auth → persistent Booking → My Shifts**.

The worker flow is now wired to Supabase contracts instead of local fixtures. Open-shift availability is read through RPC, booking is performed atomically on Postgres, and authenticated workers get a persistent **Ca của tôi** view.

## Stack

- React 19.2.8
- Vite 8.2.2
- TypeScript 7.0.2
- Responsive/PWA-first
- Supabase Auth + Postgres + RLS for the first authenticated worker flow
- Supabase JS v2 loaded from the official CDN for this dependency-light checkpoint

Node requirement: **20.19+ or 22.12+**.

## Run locally

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm test
npm run typecheck
npm run build
```

Supabase environment:

```bash
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

## Read before continuing

1. Product spec: `docs/superpowers/specs/2026-09-08-shifthue-mvp-design.md`
2. Foundation plan: `docs/superpowers/plans/2026-09-08-shifthue-mvp-foundation.md`
3. Domain contracts: `src/domain/models.ts`

## Implemented after foundation

- Responsive Worker shift feed with F&B/event filters.
- Shift detail route using the browser History API without adding a routing dependency yet.
- Booking confirmation modal with an explicit attendance acknowledgement.
- Supabase email/password sign-in and worker sign-up.
- `users` + `worker_profiles` auto-provisioning from `auth.users`.
- RLS-enabled tables for users, workers, businesses, members, shifts, and bookings.
- Public `get_open_shifts()` RPC that exposes remaining slots without exposing other workers' booking rows.
- Atomic `book_shift()` RPC with row locking, duplicate-booking protection, capacity protection, and automatic `filled` transition.
- Authenticated `get_my_bookings()` RPC and **Ca của tôi** route.
- Node test coverage for booking guards, server remaining-slot handling, auth-form validation, and Supabase row mapping.
- Mobile booking bar, auth bottom sheet, and responsive My Shifts layout.

Migration: `supabase/migrations/20260908140000_initial_worker_booking.sql`.

### Apply the first Supabase migration

The local CLI can see the ShiftHue project, but this machine currently needs Supabase's IPv4 pooler setup before `db push` can connect. Run the link step locally so the database password stays in your terminal prompt rather than chat:

```bash
supabase link --project-ref svzywsimibnedhamyhaq
supabase db push --linked --dry-run
supabase db push --linked
```

## Recommended next slice

After the migration is live and the worker booking flow is smoke-tested against real data:

1. Worker profile/onboarding fields beyond the auto-created minimum profile.
2. Cancellation flow with shift reopening/waitlist behavior.
3. Attendance lifecycle: reconfirm → check-in → check-out.
4. Analytics events for feed → detail → booking → completed worker-shift.
5. Then start the first Business create-shift vertical slice.

## MVP principles

- It should feel like booking a shift, not applying for a traditional job.
- Worker pays 0đ.
- Business pays worker directly during beta.
- No CV/cover letter flow.
- No chat/payment wallet/native app in MVP.
- Start with F&B/event shifts only.
- Optimize for completed worker-shifts, fill rate, repeat business, and no-show rate.

## Suggested local folder

If you want to keep the same convention as the Voca Learn project:

```text
/Users/kem/Desktop/prj/shifthue
```

After extracting, you can optionally initialize Git:

```bash
git init
git add .
git commit -m "chore: initialize ShiftHue MVP foundation"
```
