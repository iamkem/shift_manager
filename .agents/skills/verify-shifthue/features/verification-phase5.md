# Phase 5 — Concurrency, No-show, Worker reports, mobile and CI

## Purpose and evidence tiers

Phase 5 builds on Phases 2–4. Run only on **disposable local Docker/Supabase** with macOS Edge. A passing browser-runner test is proof of the checked local UI/RPC behavior, **not** production security certification.

```sh
npm run verify:business -- --doctor
npm run verify:phase5
npm test
npm run typecheck
npm run build
```

`verify:phase5` runs the prior phases first, then all Phase 5 cases. It creates a random Business and Owner, a Worker and two additional distinct Worker accounts. The last two accounts are verified only with **local Auth fixtures** and sent through **two concurrent booking RPCs** for a single remaining spot. Exactly one must win; a second request must fail with `SHIFT_FULL` or `SHIFT_UNAVAILABLE`, and a retry must not create an additional booking. This is **two-request concurrency**, not a load/stress test or a proof for arbitrary concurrency levels.

## No-show and report

- With a newly created, legitimate local booking, the Business's `mark_business_no_show` RPC before start + 30 minutes must return `NO_SHOW_TOO_EARLY`.
- Move only that test shift's `starts_at`/ `ends_at` to the required time window using local Postgres, not machine time.
- Open Business roster in Edge, select `Ghi nhận vắng mặt` → `Xác nhận vắng mặt`.
- Verify `shift_bookings.status=no_show`, `no_show_at IS NOT NULL`, and repeat RPC does not create extra state.
- Log in as the affected QA Worker, open `Ca của tôi` → `Đã kết thúc`, choose `Báo vấn đề` → `Khác`.
- The report button must require non-empty details. Submit and confirm one `public.reports` row. A duplicate RPC must return `REPORT_ALREADY_SUBMITTED`.

**Limitation:** Report submission is tested, not the administrative investigation, dispute resolution, notifications or real-world truth of any absence claim.

## Mobile viewport smoke

With the test Worker signed in, emulate widths 390px and 375px using Chrome DevTools Protocol (CDP), open both the Worker booking history and public homepage, verify core content and the absence of document-level horizontal overflow on each, then capture screenshots. This is **responsive layout smoke** only—not pixel-diff, accessibility, native touch gesture, Safari or physical-device testing.

## Evidence

Under ignored `.verification-results/`:

- `phase5-e2e-latest.json`: timestamp, revision, step names, RPC status summary, test result, cleanup status
- `phase5-no-show-confirmation.png`
- `phase5-worker-report.png`
- `phase5-mobile390-worker-history.png` and `phase5-mobile390-home.png`
- `phase5-mobile375-worker-history.png` and `phase5-mobile375-home.png`

Local fixture users, workplaces, shifts, bookings, and reports must be cascaded/removed and cleanup checks must PASS for an accepted run.

## CI security boundary

The added `.github/workflows/quality-gates.yml` is deliberately **static-only** for pull requests, pushes to master/main and manual workflow dispatch:

- Yarn 1 frozen lockfile install using committed `yarn.lock`
- `yarn test`
- `yarn typecheck`
- `yarn build`
- GitHub token permission `contents: read`; no secrets, Supabase URLs, migrations, QA data setup or deploy jobs

`verify:phase5` **must not be inserted into CI** without a separately provisioned throwaway environment and safe cleanup design. Existing CI workflow definitions cannot be considered "CI PASS" until GitHub actually executes them after push/PR.

## Remaining coverage

- Broader concurrency and multi-slot stress; cross-business privacy and Admin MFA
- Reporting investigation/dispute decisions, evidence attachments, appeal workflows
- Real phone OTP/SMS, physical attendance and location assurance
- Mobile Safari, Android/browser matrix, automated accessibility, screenshot-diff baselines
- Production deployment, production RLS migration drift or observability

Do not use production traffic or broad resets to close these gaps.
