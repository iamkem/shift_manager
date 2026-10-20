# Release candidate — ShiftHuế Verification Phases 1–6

## Purpose

Introduce reusable, local-only verification skills and release quality gates. One narrowly scoped behavior fix is included: after a public Business CTA and successful workplace creation, preserve intent to open the new-shift editor rather than falling back to Dashboard.

**Base production:** branch `master`, Vercel project `shifthue`, SHA `c5bd051c4dc428c69a2534cf6246244a57175093` (verified read-only). **This PR has not been published.**

## Changes to review

- `src/App.tsx`, `tests/business-activation-flow.test.ts` — Business onboarding navigation fix with a regression contract.
- `AGENTS.md` and `.agents/skills/verify-shifthue/` — instructions, Feature Maps, QA scope and evidence tiers.
- `scripts/verify-business-activation.mjs` — local static check runner.
- `scripts/verify-browser-business-e2e.mjs` — macOS Edge/CDP + disposable Supabase local tests, Phases 2–5.
- `tests/verification-phase{3,4,5,6}.test.ts` — regression/policy tests for the verification harness.
- `.github/workflows/quality-gates.yml` — read-only, pinned GitHub Actions for Node 24, frozen Yarn, tests, TS, build and static release policy. No deploy job.
- `scripts/verify-release-readiness.mjs` and `scripts/verify-production-public.mjs` — candidate integrity/readiness and anonymous GET-only public smoke.
- `docs/runbooks/release-readiness-phase6.md` — release sequencing, GO/HOLD policy and rollback considerations.

No new Supabase migration or production credential is introduced.

## Review checklist

- [ ] Confirm no `.env`, `dist/`, `.verification-results/`, user data or session tokens are staged.
- [ ] Confirm only the intended Business navigation fix changes product behavior.
- [ ] Review local QA script's direct DB test fixtures and their constrained cleanup behavior.
- [ ] Confirm Vercel's production branch and release check enforcement; CI-on-push by itself does not prevent an earlier Vercel deployment.
- [ ] Run `npm run verify:phase5` on a disposable local Supabase + macOS Edge setup.
- [ ] Run `npm run verify:release` and `npm run verify:production:public`.
- [ ] Check actual GitHub Actions run for **this PR's exact commit SHA**.
- [ ] Inspect preview deployment and deployment metadata in the correct Vercel scope.
- [ ] Only after approval and safety gates: merge/release; then confirm Vercel production SHA and run public smoke.

## Prior verified baseline (not CI results)

- Local E2E Phase 5: **49/49 PASS**, cleanup VERIFIED.
- Automated tests after Phase 6: **593/593 PASS** before this candidate review.
- Local TypeScript/build: PASS; Vite bundle-size warning remains.
- Public smoke: anonymous GET `/`, `/account`, `/manifest.webmanifest`, **3/3 PASS**.
- Current production: READY at base SHA shown above, **not** the candidate.

**Production release remains HOLD** until the exact candidate has a successful GitHub CI run, Vercel protection/deployment checks are verified and release is explicitly approved.

## Proposed PR metadata

- Branch: `feature/verify-release-phase1-6`
- Title: `test: add ShiftHuế verification phases 1–6 and release gates`
- PR base: `master`
- Suggested status: Draft until required checks/preview review are complete.
