# ShiftHuế

> **Rảnh ca nào, làm ca đó.**

Foundation repository for the ShiftHuế MVP: a hyperlocal short-shift marketplace for F&B/event work in Huế.

## Current checkpoint

Foundation base: `v0.1.0-foundation` (`93f768c`)

Current working slice: **Worker Shift Feed → Shift Detail → Confirm Booking**.

The UI slice now runs on realistic local fixtures so the interaction can be validated before backend contracts are locked. Booking availability is backed by tested domain guards rather than hard-coded button states.

## Stack

- React 19.2.8
- Vite 8.2.2
- TypeScript 7.0.2
- Responsive/PWA-first
- Supabase planned for Auth + DB + RLS when the first authenticated flow is implemented

Node requirement: **20.19+ or 22.12+**.

## Run locally

```bash
npm install
npm run dev
```

Quality checks:

```bash
npm run typecheck
npm run build
```

## Read before continuing

1. Product spec: `docs/superpowers/specs/2026-09-08-shifthue-mvp-design.md`
2. Foundation plan: `docs/superpowers/plans/2026-09-08-shifthue-mvp-foundation.md`
3. Domain contracts: `src/domain/models.ts`

## Implemented after foundation

- Responsive Worker shift feed with F&B/event filters.
- Shift detail route using the browser History API without adding a routing dependency yet.
- Booking confirmation modal with an explicit attendance acknowledgement.
- Remaining-slot calculation from booking state.
- Booking guards for unavailable/full/started/already-booked shifts.
- Node test coverage for core booking guards.
- Mobile booking bar and responsive detail layout.

## Recommended next slice

Introduce the first persistence boundary for this validated worker flow:

1. Add Supabase client + environment validation.
2. Create the first schema/migrations for users, worker profiles, businesses, shifts, and shift bookings.
3. Add RLS policies for public/open-shift reads and authenticated worker bookings.
4. Add lightweight worker auth/onboarding.
5. Replace shift/booking fixtures with repository calls while preserving the tested booking rules.
6. Add **My shifts** so a successful booking has a persistent destination.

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
