# ShiftHuế Phase 4 — Full shift lifecycle verification

## Goal

Test Worker/Business shift lifecycle against an **isolated, disposable local Supabase DB** and a real macOS Edge browser via CDP. This is a verification workflow, not an implementation of new business features.

## Execute

```sh
npm run verify:business -- --doctor
npm run verify:phase4
npm test
npm run verify:business
```

`verify:phase4` runs the existing Phase 2 + Phase 3 prerequisites and then Phase 4. No npm browser automation dependency is needed, but macOS Edge + Docker + local Supabase must already be installed/running, and port 5173 must be free. The runner refuses external Supabase URLs, existing Vite sessions and CI.

## Worker lifecycle feature map

| Step | User-visible control / RPC | Local DB evidence |
|---|---|---|
| Normal cancellation | `Ca của tôi` → `Huỷ ca đã đặt` → `Xác nhận huỷ` | `status=cancelled`, `cancellation_source=worker`, `is_late_cancellation=false` |
| Late cancellation | Same flow with QA shift starting in 3h | Late warning shown; `is_late_cancellation=true` |
| Reconfirm too early | `confirm_booking` against QA shift starting in 50h | `CONFIRM_TOO_EARLY`, booking remains `booked` |
| Reconfirm inside 24h | `Ca của tôi` → `Xác nhận sẽ đi` | `status=confirmed` |
| Check-in too early | `check_in_booking` 2h before shift | `CHECK_IN_TOO_EARLY` |
| Check-in inside 30m | `Ca của tôi` → `Xác nhận đã đến` | `status=checked_in` |
| Completion too early | Business `complete_business_booking` before Worker check-out | `CHECK_OUT_REQUIRED`, Worker remains `checked_in` |
| Check-out too early | `check_out_booking` before start | `CHECK_OUT_TOO_EARLY` |
| Check-out after start | `Đang làm` → `Xác nhận kết thúc ca` | `checked_out_at IS NOT NULL` |
| Unauthorized completion | Worker calls `complete_business_booking` | `BUSINESS_ACCESS_DENIED` |
| Business completion | Business roster → `Xác nhận hoàn thành` | `status=completed` and `worker_profiles.completed_shifts += 1` |
| Repeat completion | Owner repeats `complete_business_booking` | Idempotent; completed count stays constant |
| Worker cancellation after check-in | Worker calls `cancel_worker_booking` after check-in | `CANCELLATION_LOCKED` |
| Business cancellation after start | Owner calls `cancel_business_shift` after start | `SHIFT_CANCEL_LOCKED` |
| Business cancellation | Business shift roster → `Huỷ ca` → confirm | `shifts.status=cancelled`; related booking cancelled with source `business` |

## Local QA setup and test isolation

Phase 4 reuses **only the random Owner, Worker and workplace created by the preceding Phase 3 runner**. Additional published shifts are created under that QA workplace. The test uses direct SQL **only against the locally verified Docker Postgres** to move dates of a single QA shift into the reconfirm/check-in/check-out windows; it never rewrites real shifts or changes the server validation functions.

The owner and worker phone confirmation values come from local Auth fixtures; SMS delivery, OTP provider integration and physical attendance are **not** verified. All mutations are constrained to the random QA Business and its shifts. The finalizer cascades that QA Business's test shifts/bookings and removes both unique QA auth users; it asserts no QA records remain.

## Evidence

After a successful run, ignored directory `.verification-results/` contains:

- `phase4-e2e-latest.json`: timestamp, commit, steps, local RPC response codes, status and cleanup result
- `phase4-worker-cancellation.png`
- `phase4-business-completion.png`
- `phase4-business-cancellation.png`
- `phase4-business-cancelled-dashboard.png`

Earlier Phase 3 screenshots remain available. Reports must say **LOCAL UI PASS** and must not be presented as a production sign-off.

## What remains unverified

- Actual SMS/OTP delivery or real device GPS/presence at a workplace
- Production runtime/DB drift and operational alerting
- Multiple simultaneous Workers attempting the last slot (race/load testing)
- No-show and dispute/report handling in the live browser
- Business cancellation after the shift has started, late cancellation cutoff boundaries at exact milliseconds, Admin MFA
- Cross-browser/mobile responsiveness, visual diff baselines, full accessibility compliance

Do not run broad data resets, mass rate-limit abuse simulation or tests against production to close these gaps. Add narrowly scoped local-only scenarios as needed.
