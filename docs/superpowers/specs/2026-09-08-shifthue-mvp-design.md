# ShiftHuế MVP V0.1 — Product Design

**Date:** 2026-09-08

## 1. Product intent

ShiftHuế is a hyperlocal marketplace for short work shifts in Huế. The product should feel like **booking a shift**, not applying for a traditional job.

Worker promise: **“Rảnh ca nào, làm ca đó.”**

Business promise: **“Thiếu người ca nào, tìm người ca đó.”**

## 2. Initial market

The first market is F&B and event support in Huế. V0.1 deliberately limits job types to:

- Phục vụ
- Phụ bếp
- Setup / dọn dẹp sự kiện
- Nhân sự sự kiện

The MVP does not attempt to support all part-time jobs.

## 3. Roles

### Worker

A worker can create a short profile, browse available shifts, see shift detail, book a shift, cancel, confirm attendance, check in/out, view own shifts, and rate the workplace after completion.

### Business

A business can create a verified venue profile, create a shift, specify time/slots/pay/requirements, see booked workers, confirm completion, and rate workers.

### Admin

Admin can verify businesses, create/edit shifts on behalf of businesses, reassign/cancel bookings, handle reports, and manually operate the marketplace during the concierge beta.

## 4. Core flows

### Worker

`Shift feed → Shift detail → Confirm booking → Upcoming shift → Reconfirm → Check-in → Check-out → Completed → Review`

### Business

`Create shift → Publish → Workers book → Track fill status → Run shift → Confirm completion → Review`

### No-show / cancellation

A worker can cancel before the shift. Late cancellations and no-shows are recorded for reliability. The MVP must support a waitlist/backup concept, but automated matching can wait until after initial beta.

## 5. Shift and booking lifecycle

Shift statuses:

`draft | open | filled | in_progress | completed | cancelled`

Booking statuses:

`booked | confirmed | cancelled | checked_in | completed | no_show`

A completed worker-shift is the primary transaction unit and the eventual monetization unit.

## 6. Trust and reliability

- Business verification is manual in beta.
- Worker participation is free; no worker deposit or paid application.
- Worker reliability is represented humanly (completed shifts, punctuality, recent no-show behavior), not as an opaque decimal score.
- Business reputation is two-sided: workers can report inaccurate work descriptions or payment issues.

## 7. Payments and monetization

### Beta

- Worker pays 0đ.
- Business pays 0đ.
- Business pays worker directly by cash or bank transfer.
- ShiftHuế records completion and payment issues but does not hold payroll.

### After validation

Preferred first monetization test: charge the business a fee per **completed worker-shift** (initial hypothesis: 15.000–20.000đ). Business payment to ShiftHuế is separate from worker wages.

Future layers may include urgent-fill fees, business subscriptions, and permanent-placement fees. They are out of MVP scope.

## 8. MVP screen map

1. Landing / role entry
2. Sign up / sign in
3. Worker onboarding
4. Shift feed
5. Shift detail
6. Confirm booking modal
7. My shifts
8. Shift attendance / check-in-out
9. Worker profile
10. Business onboarding
11. Business dashboard
12. Create/edit shift
13. Business shift detail / worker roster
14. Review/report issue
15. Admin operations

## 9. Technical direction

- Responsive web first, installable/PWA-friendly.
- React + Vite + TypeScript foundation.
- Supabase is the intended backend for auth/database/RLS, added when the first real flow is implemented.
- No native app in initial beta.
- No in-app chat in MVP.
- No payroll wallet/payout system in MVP.
- No GPS/geofencing requirement in MVP; attendance can start with a shift code/QR.
- Analytics events are required before public beta.

## 10. Core data entities

- users
- worker_profiles
- businesses
- business_members
- shifts
- shift_bookings
- shift_checkins
- reviews
- notifications
- reports

## 11. Beta success criteria

Initial beta target:

- 5 real businesses
- 20–50 real workers
- 100 completed worker-shifts

Primary metric: **completed worker-shifts**.

Supporting metrics:

- Fill rate
- No-show rate
- Worker second-booking rate
- Repeat-business rate
- Time to fill a shift

## 12. Explicitly out of scope

- Full-time job board features
- CV upload and cover letters
- Worker subscription/premium tier
- Worker deposits
- In-app payroll/payout
- In-app chat
- Automated AI matching
- Broad job categories outside the initial F&B/event wedge
- Native iOS/Android applications
