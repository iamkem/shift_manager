# ShiftHuế

> **Rảnh ca nào, làm ca đó.**

Foundation repository for the ShiftHuế MVP: a hyperlocal short-shift marketplace for F&B/event work in Huế.

## Current checkpoint

`v0.1.0-foundation`

This download intentionally contains **foundation only**, not fake marketplace functionality. The product decisions are recorded and the app builds; the first real flow should be implemented in the next session.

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

## Recommended next slice

Implement **Worker Shift Feed → Shift Detail → Confirm Booking** first.

Do it as a vertical slice rather than building every screen shell:

1. Add routing only for the routes required by the slice.
2. Define sample/fixture shifts and write UI behavior tests first.
3. Build the responsive shift card/feed.
4. Build shift detail.
5. Build booking confirmation guard.
6. Then introduce Supabase schema/auth when the UI flow is stable enough to persist real bookings.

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
