# ShiftHuế — Phase 6 Release Readiness and Production Verification

**Scope:** Validate the exact proposed ShiftHuế release candidate from Phases 1–5. A local PASS **does not authorize a deployment**.

## Commands and evidence

```sh
# Run on macOS with approved disposable local Supabase + Microsoft Edge
npm run verify:phase5

# Offline release gate (tests, TypeScript, build, Git/file review)
npm run verify:release

# Public, anonymous GET-only checks. Never sends credentials or calls RPC.
npm run verify:production:public
```

- `.verification-results/phase5-e2e-latest.json`: local browser/RPC evidence and confirmed cleanup.
- `.verification-results/release-readiness-latest.json`: revision SHA, working-tree status, SHA-256 release candidate fingerprint, local check results and release blockers.
- `.verification-results/production-public-latest.json`: public-only HTTP response/header check results. Does **not** identify the Vercel deployment revision.
- Keep these evidence files **git-ignored**; do not upload screenshot, credentials, phone fixtures or auth state in release PRs.

For a clean, reproducible candidate, the release fingerprint from preflight must correspond to reviewed files and the final commit. **Any material change to source or verification scripts after QA invalidates the sign-off until relevant tests are rerun.**

## Quality gate decision

| Gate | Required evidence | Status meaning |
|---|---|---|
| G1 Local static + build | `npm run verify:release` exit 0 with local report PASS | Local PASS only |
| G2 Business/Worker E2E | `verify:phase5` UI PASS and cleanup VERIFIED from approved local test DB | Local E2E PASS |
| G3 No accidental secrets | `git diff --check`, no tracked `.env` or QA evidence, candidate fingerprint generated | Local security gate PASS |
| G4 PR and CI | GitHub Actions **actual run** for exact proposed SHA; successful tests, TS/build and static policy job | Cannot confirm from local alone |
| G5 Vercel release protection | Confirm mapped Vercel project/team, production branch, required GitHub checks or Vercel Deployment Checks; inspect target deployment SHA | Manual/account-authorized |
| G6 Production smoke | Anonymous GET-only home/account/manifest and headers; optional separately authorized real-user manual verification | Read-only HTTP PASS is **not** auth/RPC PASS |
| G7 Go / No-Go | G1–G6 evidenced, migration compatibility understood, owner approves release | HOLD unless explicitly satisfied |

**Release policy:** Never infer production GO from a dirty local checkout, passing source tests, a successful old deployment or a public HTTP 200 alone. Never auto-push to `master` while Vercel's production branch is linked if GitHub checks are not enforced as deployment prerequisites.

## CI design

`.github/workflows/quality-gates.yml` is intentionally limited to:
- Read-only GitHub token; pinned checkout/setup-node actions; no persisted Git credentials.
- Node 24 (matching the configured Vercel project runtime), Yarn 1 frozen lockfile install; tests, TypeScript, build and `yarn verify:release --ci`.
- No production tokens, remote Supabase, Auth or data mutations, browser fixtures, or deploy jobs.
- Run on pull requests, pushes to main/master, manual dispatch.

**This workflow is created locally and has not been observed running on GitHub.** After a reviewed PR is opened, verify the status on the exact commit and require this check via GitHub branch rules and/or Vercel Deployment Checks *before* making the branch eligible for production.

## Safe production inspection

`verify:production:public` makes three bounded same-origin HTTPS GET requests to:

1. `https://shifthue.vn/`
2. `https://shifthue.vn/account`
3. `https://shifthue.vn/manifest.webmanifest`

Checks are restricted to HTTP status, expected HTML/manifest content and CSP, X-Content-Type-Options, X-Frame-Options headers. It does not authenticate or call API endpoints, and it does not send SMS, book shifts, post reports, or access user data.

**Production baseline rechecked 2026-10-21:** Vercel project `shifthue` reported latest READY production deployment `dpl_EaeJDugs6XDZz5Ey3wZxz5zwFK2Q` on `master`, SHA `3b932baa3c7e3b1d43477bc4f3d29038167822a6` (merge of Verification Phases 1–6, PR #1). This superseded the previous checked baseline `c5bd051c4dc428c69a2534cf6246244a57175093`. Project/deployment lookups without team scope worked; prior team-scoped access returned 403. A public GET cannot independently identify the deployed commit. **Recheck exact live SHA before every release; this dated snapshot is not a permanent deployment guarantee.** The proposed G4 candidate has not been deployed.

## Release sequence (after explicit authorization)

1. Review and stage only intended source, tests, docs, workflow. Confirm `.env`, local QA evidence and `dist/` remain ignored.
2. Commit a reviewed candidate on a non-production branch; compare its SHA/changed files to local evidence.
3. Open PR; wait for and review actual required CI result for that commit. Inspect preview build and confirm environment parity; do not test production with QA mutations.
4. Inspect Vercel project/team/target, default production branch and deployment protection. Confirm that GitHub checks block production release if red.
5. Perform release or merge only with explicit approval. If DB migrations are ever required, review the *forward* migration and version compatibility separately; do not replay historical pre-beta cleanup migrations.
6. Immediately afterward confirm deployment SHA, public smoke, public pages, minimal manual auth flow by the authorized operator if approved, and monitoring/log errors. Document exact UTC time and result.
7. If a regression is found, stop promotion and investigate. Rollback requires explicit authorization and awareness that Vercel rollback can disable automatic future domain assignment.

## Current outstanding risks

- Phases 1–5 were developed in a dirty local checkout and were not committed/pushed.
- GitHub Actions execution / required checks not yet confirmed.
- Latest observed Vercel baseline SHA is `3b932baa` (2026-10-21), but the proposed G4 candidate has not been committed or deployed; the candidate SHA and associated required deployment checks remain unverified.
- Real OTP/SMS, admin MFA, full production authorization, RLS migration parity, Safari/device tests, load tests and reporting disputes are outside automated verification.
- Vite's large JS chunk (>500 kB) is a performance warning, not a typecheck/build failure.
- Legacy `public-beta-release.md` applies to a past cleanup/release event; its previous checkmarks are not current candidate sign-off.
