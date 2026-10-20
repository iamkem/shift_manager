---
name: verify-shifthue
description: Verify ShiftHue's React/Vite Business onboarding, booking, trust, lifecycle, concurrency, reports, responsive UI and release readiness; validate local, CI and public HTTP evidence separately. Use for Business changes, booking, security reviews, QA, or release checks.
---

# Verify ShiftHue

Use this skill for ShiftHue under the project checkout. Start by checking `git status --short`. Read `features/README.md` and the relevant feature map. This is a **tiered verification system**: the code-quality gate works offline, while real RPC and UI behavior need a dedicated local Supabase test environment. Never call the first stage end-to-end proof.

## Launch

- Offline quality gate: `npm run verify:business`; no server or remote API is required.
- Browser E2E on macOS with installed Microsoft Edge: `npm run verify:business:ui` (Phase 2). Expanded Phase 3: `npm run verify:phase3` (Business activation + Worker booking + trust gates + Business restriction). Full local lifecycle Phase 4: `npm run verify:phase4` (includes Phase 2/3 and adds cancellation, reconfirm, check-in/out, Business completion and cancellation). Phase 5: `npm run verify:phase5` (also two Worker last-slot RPC race, Business no-show, Worker report, 375/390px responsive smoke). Both use isolated headless Edge and local Vite on port 5173, random disposable accounts, local Auth/RPC/Postgres, and verified QA cleanup. Never run while another app uses port 5173 or when local DB is not disposable.
- Local Business/RPC verification: check `npm run verify:business -- --doctor` first. Start **your own** local Supabase stack separately if needed; do not run `supabase start` automatically as part of this skill.
- To serve the React UI against local-only Supabase: `npm run qa:dev`. Its script `scripts/dev-ui-audit.mjs` reads `supabase status` and rejects non-loopback API/DB URLs before launching Vite.
- Read the Vite output for the actual local port (usually 5173); wait for the ready message, then access its loopback URL. Do not use `npm run dev` with production-like `.env` as a QA substitute.
- Never drive an existing Vite/Supabase instance owned by the user or another agent without their approval. This repo's QA launcher does not reserve unique ports or separate DB fixtures, so treat concurrent sessions as unsafe.

## Doctor

Run `npm run verify:business -- --doctor`. It checks the Node/runtime fixtures and prints whether a strictly local Supabase API is available at `http://127.0.0.1:54321`. Missing Docker/local Supabase blocks RPC and UI verification **but not** offline code tests.

Confirm `git status --short` before starting. Do not read, print, or copy secrets from `.env`, Supabase service-role configuration, or auth stores.

## Drive

1. Run `npm run verify:business`: five focused Node test files, TypeScript check, and Vite build. Record the exit code and test counts. Several tests assert source patterns, not user behavior; label them accordingly.
2. When local Supabase/Docker is healthy and a disposable local database has been approved for mutation, run `npm run verify:business -- --local-rpc`. This invokes the existing `scripts/local-marketplace-auth-smoke.mjs`, which uses real local Auth JWTs and RPCs, verifies legitimate publishing and restrictions, then attempts cleanup. Inspect any failure for partial test records before re-running.
3. For an actual browser journey, run `npm run verify:business:ui` on macOS with Edge + Docker/Supabase local already running. The script checks homepage, registration/auth, Business creation with automatic continuation, draft, publish, local database states and logged-out Worker visibility; verifies successful browser RPC network responses. It fails if the continuation needs a manual workaround. Windows/browser-missing environments remain `NOT VERIFIED` until an equivalent runner exists.
4. For Phase 3, run `npm run verify:phase3`. The runner uses its own local-only Vite instance (not `qa:dev`), checks anonymous auth gate, phone gate, attendance acknowledgement, unverified workplace warning, Worker booking/My Shifts, Owner self-book rejection, restricted Business exclusion and publish denial. Its phone-confirmed Auth fixture touches only unique QA users in the local DB; it does NOT test actual SMS/OTP verification. Check UI **and** database/network results. Do not use production accounts, URLs or live SMS.
5. For Shift lifecycle changes run `npm run verify:phase4` on disposable local Supabase; see `features/verification-phase4.md`. It advances **only a newly created QA shift's dates** with local DB SQL, never system clock or production data. A real UI click plus local RPC/state checks prove the paths. Do not interpret time-fixture tests as real-world attendance.
6. For concurrency, no-show/report or responsive changes, run `npm run verify:phase5` on disposable local Supabase. The concurrency probe is only two concurrent requests, not a stress test. Report/admin decisions and actual mobile devices are out of scope. See `features/verification-phase5.md`.
7. For a release candidate, read `docs/runbooks/release-readiness-phase6.md`, run `npm run verify:release`, and optionally `npm run verify:production:public` (three anonymous GETs). A local PASS never authorizes deployment; release remains HOLD until the exact commit's GitHub Actions and Vercel deployment SHA/branch checks are verified.
8. If the user has explicitly permitted a local test fixture, `npm run qa:seed` is available but mutates the local DB. It is **not** a default or invisible prerequisite.

## Evidence

For each claim record: git commit SHA, exact command/feature step, environment (offline/local), exit code, test count, time, observed success/failure, and any blockers. Browser E2E leaves a redacted JSON report and screenshot under ignored `.verification-results/` on the Mac. For a real UI drive also capture the action sequence, UI result, network response, and resulting local DB state; redact tokens, phone numbers and personal data.

Proof tiers:
- `STATIC PASS`: automated source tests / typecheck / build passed.
- `RPC PASS`: real local authenticated RPC smoke passed and cleanup completed.
- `UI PASS`: real local browser interaction and persistent side effects observed.
- `BLOCKED` or `NOT VERIFIED`: prerequisites absent or stage not run.

Never collapse the first two levels into `UI PASS`.

## Cleanup

The offline gate runs no persistent server; build outputs under ignored `dist/` may be refreshed. If you launched `qa:dev`, stop only **that process** via its owning terminal; never `killall` or kill by process name. Local RPC smoke includes its own cleanup; confirm it printed `LOCAL CLEANUP DONE`. If cleanup fails, report the exact blocker; do not run broad delete/reset commands. Keep evidence separate and do not delete it.

## Helpers

- `scripts/verify-business-activation.mjs`: offline gate (`npm run verify:business`); `--doctor` environment check; `--local-rpc` explicitly requested local Auth+RPC smoke.
- `scripts/local-marketplace-auth-smoke.mjs`: existing local-only authenticated RPC probe.
- `scripts/dev-ui-audit.mjs`: existing local-only Vite launcher.
- `scripts/verify-browser-business-e2e.mjs`: Edge CDP browser E2E runner. `--phase3` adds Worker booking and restriction cases; local-only disposable user/Business/shift/booking records, never production or live SMS.
- `features/worker-booking.md`, `features/verification-phase3.md`, `features/verification-phase4.md`, `features/verification-phase5.md`: test scenarios, local-only fixtures and exclusions.
- `.github/workflows/quality-gates.yml`: pinned, read-only static CI after push/PR (tests, typecheck, build, release policy); do not claim it ran merely because the file exists.
- `scripts/verify-release-readiness.mjs`, `scripts/verify-production-public.mjs` and `docs/runbooks/release-readiness-phase6.md`: Phase 6 release/production verification without mutation.
- `features/README.md`: feature index and coverage status.

Do not commit, push, deploy, migrate production, or change Subagent permissions based on a passing verification command. Subagents default to read-only analysis/review unless the user explicitly expands scope.
