# ShiftHuế

> **Rảnh ca nào, làm ca đó.**

Foundation repository for the ShiftHuế MVP: a hyperlocal short-shift marketplace for F&B/event work in Huế.

## Current checkpoint

Foundation base: `v0.1.0-foundation` (`93f768c`)

Current working slice: **Business Dashboard → Worker Roster → Confirm Completion**.

The first worker transaction can now be closed from both sides. After a worker books, reconfirms, checks in, and checks out, an authorized `business_members` account can open the business dashboard, inspect that shift's roster, and explicitly confirm the worker-shift as completed. Completion remains a server-side transition and increments the worker's completed-shift history exactly once.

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
- Membership-aware **Doanh nghiệp** dashboard shown only to authenticated users present in `business_members`.
- Business shift summary RPC and roster RPC with membership checks at the database boundary.
- `complete_business_booking()` locks the booking, requires worker check-out, is idempotent for completed rows, and increments `worker_profiles.completed_shifts` once.
- Responsive business dashboard, roster timeline, and explicit completion confirmation modal.
- Node test coverage for booking guards, attendance windows, business completion rules, auth validation, Supabase/business row mapping, and user-facing error copy.
- Mobile booking bar, auth bottom sheet, attendance confirmation sheet, responsive My Shifts, and responsive Business views.

Migrations applied to the linked ShiftHue Supabase project:

- `supabase/migrations/20260908140000_initial_worker_booking.sql`
- `supabase/migrations/20260908150000_worker_attendance.sql`
- `supabase/migrations/20260908162000_beta_test_shift_timing.sql` — beta E2E timing only
- `supabase/migrations/20260908162500_beta_test_shift_checkin_window.sql` — beta E2E timing only
- `supabase/migrations/20260908163000_beta_test_shift_checkout_window.sql` — beta E2E timing only
- `supabase/migrations/20260908164000_business_completion_flow.sql`
- `supabase/migrations/20260908165000_beta_test_business_access.sql` — gives the current beta tester membership on the business tied to the test booking

The beta-only migrations exist to preserve remote migration history and should be replaced/cleaned up before public beta data is introduced.

## Recommended next slice

Now that the first completed worker-shift transaction is closed end-to-end:

1. Proper Business onboarding/invite instead of beta/manual membership setup.
2. Business create/edit/publish shift flow.
3. Worker cancellation + late-cancellation/no-show handling and shift reopening/waitlist behavior.
4. Reviews/report issue after completion.
5. Analytics events for feed → booking → attendance → completed worker-shift before public beta.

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
