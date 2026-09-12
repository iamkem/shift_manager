# ShiftHuế Local UI Audit Dataset — Design

Date: 2026-09-12

## Goal

Create an opt-in, local-only QA dataset that makes every important Worker, Business, Trust, and Admin UI state reproducible for Phase E copy/UI audit without repopulating the cleaned remote beta environment.

## Boundaries

- The dataset must never be part of production migration history.
- Remote Supabase must remain empty until the first real Business production smoke.
- All QA identities use local Supabase Auth accounts with test-only credentials.
- The seed runner must abort unless the resolved Supabase API/DB target is localhost/127.0.0.1.
- `supabase db reset` must stay clean by default; fixtures appear only after an explicit `npm run qa:seed`.
- Do not modify `.env` to point at local Supabase. Use `npm run qa:dev` to start Vite with local-only environment variables.

## Files and responsibilities

- `supabase/fixtures/ui-audit.sql`: deterministic, idempotent database fixture for Businesses, memberships, invites, shifts, bookings, reviews/reports, and verification lifecycle states. It consumes fixed local QA user UUIDs created by the runner.
- `scripts/seed-ui-audit.mjs`: verifies local Supabase, resolves the Docker Postgres container carrying the local project label, then pipes the SQL fixture to `psql` inside that container with `ON_ERROR_STOP=1`.
- `scripts/dev-ui-audit.mjs`: resolves local Supabase status and starts Vite with local URL + publishable/anon key only, without touching project `.env`.
- `tests/ui-audit-dataset.test.ts`: static safety/coverage tests for local guards, fixture separation from migrations, required personas/states, and package scripts.
- `docs/runbooks/ui-audit-dataset.md`: persona login table, commands, expected state coverage, reset/reseed workflow.

## Personas

Use deterministic local-only UUIDs and emails. Because E0 is strictly local-only, the SQL fixture creates `auth.users` + `auth.identities` directly with bcrypt-hashed QA passwords, then the existing auth trigger creates the matching public user/profile rows.

1. `qa.worker@shifthue.local` — verified email + verified phone, normal Worker with history.
2. `qa.worker-unverified@shifthue.local` — verified email, phone not verified; used for phone-gate states.
3. `qa.owner@shifthue.local` — verified phone; Owner of multiple QA Businesses in different verification states.
4. `qa.manager@shifthue.local` — verified phone; Manager membership, no Owner verification authority.
5. `qa.admin@shifthue.local` — Admin role for Admin queue UI. MFA enrollment itself is not synthetically created; Admin MFA enrollment remains a manual local action when E4 needs the actual AAL2 gate.

All local QA accounts share one test-only password documented in the local runbook. No real email/phone data is used.

## Business and verification state coverage

Create five QA Businesses with fixed fixture UUIDs:

- Verified: publishable Business with open/filled/in-progress/completed/cancelled shifts.
- Pending: submitted verification, 4 pending checks.
- Needs info: submitted verification with one failed/pending signal and decision note.
- Under review: current submission + passed checks, `is_verified=false`, evidence preservation hold.
- Revoked: case revoked, `is_verified=false`, previous verification history retained.

Evidence rows use fake local storage paths only; no real document is required for basic list/detail copy audit. Evidence preview-specific QA can upload a harmless local dummy file separately if needed during E4.

## Worker lifecycle coverage

Create deterministic shifts/bookings for:

- open shift with slots;
- filled shift;
- booked shift needing future reconfirmation state;
- confirmed shift near check-in window;
- checked-in/in-progress shift;
- completed shift with review state;
- early cancellation;
- late cancellation;
- no-show;
- cancelled Business shift.

Worker profile reliability values are populated locally to exercise progress/reliability copy.

## Trust and team coverage

Include:

- positive and neutral/problem review examples;
- Worker `deposit_request` report;
- open and resolved verification flags;
- pending and expired Manager invites;
- Owner and Manager memberships.

## Commands

- `npm run qa:seed`: require a running local Supabase stack, create local Auth personas, then idempotently reseed the UI audit dataset.
- `npm run qa:dev`: require local Supabase, then start Vite pointing only to local Supabase.
- Recommended reset: `supabase db reset && npm run qa:seed`.

## Safety

The runner validates both `API_URL` and `DB_URL` returned by `supabase status -o json`. Any non-loopback host aborts with `QA_LOCAL_ONLY`. Fixture SQL is executed only inside the Docker container labelled for the local Supabase project; no `--linked`, remote DB URL, or service-role path exists in the runner.

No remote project ref, production URL, service-role value, real account identifier, or secret is committed.

## Acceptance criteria

- Automated tests prove local-only guards and expected state strings exist.
- `npm run qa:seed` completes against Docker-backed local Supabase.
- Running it twice remains successful and produces the same intended dataset counts.
- QA Auth rows contain valid bcrypt password hashes and email identities; the first E1 manual checkpoint confirms password login through the app when using `npm run qa:dev`.
- Local readback confirms required shift, booking, invite, review/report, and verification states.
- Full project tests/typecheck/build remain green.
- Remote linked marketplace/trust remains free of all QA fixture identities/rows after E0. Legitimate post-cleanup analytics may accumulate from normal app usage and must not be deleted just to keep a zero count.
