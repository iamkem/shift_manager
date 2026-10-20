# Phase 3 — Booking and marketplace restrictions

Phase 3 extends the Phase 2 business publish E2E with Worker booking + authorization/security negative cases.

## Server-authoritative checks

- Business Owner may not book own shift. Verify the exact error `SELF_BUSINESS_BOOKING_NOT_ALLOWED` **after** confirming the unique local owner's test phone; a prior phone-gate rejection is not sufficient evidence.
- Business with `marketplace_status=restricted` must disappear from `get_open_shifts` for anonymous viewers.
- Authenticated Owner attempting `save_business_shift_v2(p_publish=true)` for their restricted workplace must receive `WORKPLACE_RESTRICTED`.
- The restricted shift must disappear from the Worker browser feed after reloading.

The runner changes marketplace status only for the random local QA Business that it created. These checks do not claim anything about production deployment, live RLS drift, SMS provider security, or all possible abuse vectors.

## How to run

```sh
npm run verify:business
npm run verify:phase3
npm test
```

All commands need to PASS before reporting a local Phase 3 acceptance. Browser test is currently macOS + Microsoft Edge only. Screenshot and redacted RPC evidence are stored in `.verification-results/`, git-ignored.

## Not verified

- Automated browser tests of rate-limit thresholds, impersonation, cross-account private reads and Admin MFA.
- Multi-worker capacity/race-condition stress.
- Production user flows, logs and real OTP/SMS.
- Accessibility snapshots, pixel-diff baselines and mobile-device viewport matrix.

The test must not be extended to these cases through production traffic or high-volume abuse simulation.
