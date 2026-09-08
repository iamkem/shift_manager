# ShiftHuế

> **Rảnh ca nào, làm ca đó.**

Foundation repository for the ShiftHuế MVP: a hyperlocal short-shift marketplace for F&B/event work in Huế.

## Current checkpoint

Foundation base: `v0.1.0-foundation` (`93f768c`)

Current working slice: **My Shifts → Reconfirm → Check-in → Check-out**.

The worker flow now continues past booking into attendance. Workers reconfirm during the final 24 hours before a shift, can check in from 30 minutes before start, and record check-out after the shift begins. Check-out does not self-complete the transaction: the booking remains pending until the business confirms completion.

## Stack

- React 19.2.8
- Vite 8.2.2
- TypeScript 7.0.2
- Responsive/PWA-first
- Supabase Auth + Postgres + RLS for the first authenticated worker flow
- Supabase JS v2 loaded through jsDelivr for this dependency-light checkpoint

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
- Worker attendance lifecycle with server-side `confirm_booking()`, `check_in_booking()`, and `check_out_booking()` guards.
- Reconfirm opens only in the final 24 hours before a shift; check-in opens 30 minutes before start.
- Check-out records `checked_out_at` but deliberately leaves completion for the business side.
- Node test coverage for booking guards, attendance windows, server remaining-slot handling, auth-form validation, Supabase row mapping, and worker-facing error copy.
- Mobile booking bar, auth bottom sheet, attendance confirmation sheet, and responsive My Shifts layout.

Migrations:

- `supabase/migrations/20260908140000_initial_worker_booking.sql`
- `supabase/migrations/20260908150000_worker_attendance.sql`

Both migrations are applied to the linked ShiftHue Supabase project.

## Recommended next slice

Close the first completed worker-shift transaction from the business side:

1. Business account/onboarding and membership-aware dashboard.
2. Shift roster showing booked/confirmed/checked-in/checked-out workers.
3. Business confirmation that a checked-out worker completed the shift.
4. Update worker completed-shift history/reliability fields from that confirmation.
5. Then add create/edit shift and cancellation/waitlist behavior.
6. Add analytics events before the public beta.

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
