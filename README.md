# ShiftHuế

> **Rảnh ca nào, làm ca đó.**

Foundation repository for the ShiftHuế MVP: a hyperlocal short-shift marketplace for F&B/event work in Huế.

## Current checkpoint

Foundation base: `v0.1.0-foundation` (`93f768c`)

Current working slice: **Business Onboarding → Owner + Manager**.

A single ShiftHuế account can now stay Worker-capable while also creating or managing workplaces. Creating a workplace makes the caller Owner, new workplaces remain unverified/draft-only until ShiftHuế verifies them, and Owner can manage 7-day in-app Manager invitations. Owner/Manager operator permissions are standardized, while their own workplace shifts are hidden from Worker feed and blocked again at `book_shift()` to prevent self-booking.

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
- **Doanh nghiệp** is available to every signed-in account; business capability is additive and comes from `business_members`, while Worker capability remains available on the same account.
- Business shift summary RPC and roster RPC with membership checks at the database boundary.
- `complete_business_booking()` locks the booking, requires worker check-out, is idempotent for completed rows, and increments `worker_profiles.completed_shifts` once.
- Responsive business dashboard, roster timeline, and explicit completion confirmation modal.
- Business create/edit shift form with draft and publish actions.
- `save_business_shift()` restricts writes to owners/managers, requires verified businesses before publish, and prevents capacity from dropping below active bookings.
- Published future shifts appear in the Worker Feed while drafts stay business-only.
- Worker cancellation is limited to future `booked`/`confirmed` bookings; cancelling a full shift reopens it for another worker.
- Business cancellation is limited to owner/manager accounts and future published shifts; active bookings are cancelled atomically with the shift.
- Destructive cancellation actions require an explicit confirmation modal on both worker and business flows.
- Worker cancellation stores `cancellation_source` and `is_late_cancellation`; cancellations inside 12 hours are surfaced as **Huỷ sát giờ**.
- Owner/manager accounts can call `mark_business_no_show()` after a 30-minute grace period when a booked/confirmed worker never checked in.
- Business roster reliability uses concrete 90-day signals: completed shifts, recent late cancellations, and recent no-shows. No synthetic reliability score is shown.
- Completed bookings expose two-sided reviews using `Tốt / Ổn / Có vấn đề`, side-specific tags, and an optional comment; reviews can be edited for 72 hours from their original `created_at`, and edits never reset that window.
- Workers can privately report business issues and owners/managers can privately report worker issues; one report is allowed per booking + actor side, with no automatic reliability penalty or suspension.
- Review/report authorization is RPC-owned, validates legitimate dual-role accounts through `p_actor_side`, and derives the target side server-side rather than trusting client target IDs.
- Worker `Ca của tôi` and business roster expose only the current side's own review/report state; cross-side review content remains hidden.
- First-party beta analytics records only `feed_viewed`, `shift_viewed`, and `booking_cta_clicked`, with a random browser session that rotates after 30 minutes of inactivity.
- Analytics writes are best-effort and never block navigation, auth, booking, or attendance flows; raw `analytics_events` rows are not directly readable by normal clients.
- `shift_bookings.completed_at` stores exact future completion time and `shifts.published_at` stores first publication time; historical beta rows use conservative backfills where source timestamps exist.
- Admin-only `get_beta_funnel()` and `get_beta_metrics()` provide the stable funnel plus completed worker-shifts, conversion, reliability, fill-rate, and repeat-behavior metrics without adding an analytics dashboard yet.
- Worker-only accounts can create a workplace in-app; creation is atomic, caller becomes Owner, and the new business starts `is_verified = false` while keeping the same worker profile/account.
- Owner can invite Managers by normalized email, see active Owner/Manager team members, revoke pending 7-day invites, and remove Managers. Invite acceptance is matched to the authenticated JWT email and never downgrades an existing Owner.
- Manager can operate shifts/roster/completion/no-show/trust flows but cannot manage Managers or invitations; legacy hidden `member` rows do not receive beta operator authority.
- Authenticated Worker feed excludes shifts from businesses where the current user is Owner/Manager, and `book_shift()` independently rejects stale/direct self-book attempts with `SELF_BUSINESS_BOOKING_NOT_ALLOWED`.
- Node test coverage for analytics session/event contracts, booking guards, attendance windows, cancellation/reliability rules, trust validation, business completion rules, business shift validation, auth validation, Supabase/business row mapping, and user-facing error copy.
- Mobile booking bar, auth bottom sheet, attendance confirmation sheet, responsive My Shifts, and responsive Business views.

Migrations applied to the linked ShiftHue Supabase project:

- `supabase/migrations/20260908140000_initial_worker_booking.sql`
- `supabase/migrations/20260908150000_worker_attendance.sql`
- `supabase/migrations/20260908162000_beta_test_shift_timing.sql` — beta E2E timing only
- `supabase/migrations/20260908162500_beta_test_shift_checkin_window.sql` — beta E2E timing only
- `supabase/migrations/20260908163000_beta_test_shift_checkout_window.sql` — beta E2E timing only
- `supabase/migrations/20260908164000_business_completion_flow.sql`
- `supabase/migrations/20260908165000_beta_test_business_access.sql` — gives the current beta tester membership on the business tied to the test booking
- `supabase/migrations/20260908170000_business_shift_editor.sql` — owner/manager create/edit/publish RPC
- `supabase/migrations/20260908172000_cancellation_flow.sql` — worker cancellation with slot reopening + business whole-shift cancellation
- `supabase/migrations/20260909020000_worker_reliability.sql` — late-cancellation classification, no-show RPC, and 90-day reliability signals
- `supabase/migrations/20260909050000_beta_test_no_show_window.sql` — beta-only no-show E2E fixture
- `supabase/migrations/20260909070000_reviews_reports.sql` — private review/report tables, server-authorized writes, and side-scoped read state
- `supabase/migrations/20260909080000_review_edit_window.sql` — locks review edits after 72 hours while keeping private reports available
- `supabase/migrations/20260909090000_beta_analytics.sql` — first-party event storage, completion/publication timestamps, and admin-only funnel + beta metric RPCs
- `supabase/migrations/20260909100000_business_onboarding_invites.sql` — workplace creation, private Manager invite lifecycle, Owner team management RPCs
- `supabase/migrations/20260909101000_business_permissions_self_booking.sql` — standardized Owner/Manager operator permissions plus feed/backend self-book protection
- `supabase/migrations/20260909102000_business_invite_read_fix.sql` — qualifies invite expiry reads after DB lint found an ambiguous PL/pgSQL output-column name

The beta-only migrations exist to preserve remote migration history and should be replaced/cleaned up before public beta data is introduced.

## Recommended next slice

Close the remaining beta-operational gaps:

1. Public-beta fixture cleanup + lightweight verification/admin concierge before introducing real business data.
2. Waitlist/backup behavior for cancelled slots if beta demand shows frequent full-then-cancelled shifts.
3. Admin moderation/concierge tooling for private reports after enough real beta cases exist.
4. Add an analytics dashboard only after real beta data makes the required views clear.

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
