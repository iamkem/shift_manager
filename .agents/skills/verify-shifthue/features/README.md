# ShiftHue verification feature map

This map is maintained for the local React/Vite app and authenticated Supabase RPCs.

| Feature | Map | Automated stage | Real browser stage |
| --- | --- | --- | --- |
| Business activation | [business-activation.md](business-activation.md) | Source/contract tests | Automated local macOS Edge CDP runner |
| Draft and publish shift | [draft-publish.md](draft-publish.md) | Form/source tests; local DB checks | Automated local macOS Edge CDP runner |
| Worker booking and phone/workplace acknowledgement | [worker-booking.md](worker-booking.md) | Local Auth and Postgres assertions | Phase 3 Edge browser PASS on local |
| Marketplace restrictions and self-book guard | [verification-phase3.md](verification-phase3.md) | Authenticated negative RPCs | Phase 3 Edge browser + public feed |
| Worker/Business shift lifecycle | [verification-phase4.md](verification-phase4.md) | Time-window guards, cancellation/completion RPCs | Phase 4 Edge UI and local DB lifecycle checks |
| Concurrency, no-show, reports, mobile and CI | [verification-phase5.md](verification-phase5.md) | 2-Worker last-slot RPC race, report DB assertions, static CI | Phase 5 Edge UI + viewport screenshots |
| Release readiness and public production smoke | [release-readiness-phase6.md](../../../../docs/runbooks/release-readiness-phase6.md) | Git hygiene, checks, fingerprints, read-only HTTP | Production deployment SHA and CI stay HOLD until verified |
| Other abuse and trust gates | [business-abuse.md](business-abuse.md) | Source/SQL guards; opt-in local RPC smoke | NOT VERIFIED by Phase 4 (rate limits, Admin MFA, cross-account privacy) |

Start with `npm run verify:business -- --doctor`; run `npm run verify:business` for the offline verification gate. Use `npm run verify:phase3` for the local booking/security suite; `npm run verify:phase4` also verifies Worker/Business lifecycle transitions. `npm run verify:phase5` covers a two-Worker last-slot race, no-show/report and mobile smoke. `npm run verify:release` runs local release preflight, and `npm run verify:production:public` checks public HTTP only. For real DB checks use a disposable local Supabase environment only.

The recorded status is NOT VERIFIED until there is concrete evidence. Never promote source-code text assertions to real authorization proof.
