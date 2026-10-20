# ShiftHue — DevSpace agent instructions

## Scope and safety
- Primary stack: React + Vite + TypeScript; Supabase Auth/Postgres/RLS.
- Never use production accounts, Supabase service-role credentials, remote SQL mutations, live SMS, or production data for automated tests.
- Keep .env, auth stores, connection tokens, and private user data out of reports, logs and commits.
- Preserve unrelated changes. Do not reset, force-push, clean, commit, deploy or publish without separately authorized scope.
- DevSpace Subagents (Codex/Copilot) default to read-only analysis, code review and reporting. Do not delegate file writes or deployment.

## Verification
- Before Business/shift/security changes, read `.agents/skills/verify-shifthue/SKILL.md`.
- Run `npm run verify:business -- --doctor` followed by `npm run verify:business` for affected Business flows.
- For changes involving Worker booking, Business restrictions or trust gates, run `npm run verify:phase3` only on an approved disposable local Supabase stack with Edge on macOS. Phone fixture covers local Auth state only, never live OTP.
- For attendance, cancellation or completion changes, run `npm run verify:phase4` on the disposable local Supabase + Edge environment, then `npm test` and TypeScript/build checks.
- For concurrency/no-show/report/mobile changes, use `npm run verify:phase5` only against disposable local Supabase. It adds exactly two concurrent booking requests; do not extend to unbounded load testing.
- Before considering release, read `docs/runbooks/release-readiness-phase6.md` and run `npm run verify:release`. Public production GET-only smoke: `npm run verify:production:public`. Never infer deployment SHA, GitHub CI result, or production auth/booking correctness from these local checks.
- For broader code changes, also run `npm test`.
- Do not describe static source tests as verified browser UX, live database RLS or production behavior.
- Local authenticated RPC verification is opt-in and only against confirmed isolated Supabase loopback API, with cleanup checked.
- Record which checks ran, results, environment, and what remains unverified.

## Source of truth
- Current application code and migrations take precedence over historical README checkpoint text.
- Feature map: `.agents/skills/verify-shifthue/features/README.md`.
- Existing destructive release/cleanup procedures require explicit separate authorization.
- `.github/workflows/quality-gates.yml` runs only static checks after GitHub push/PR. Never add local E2E or production keys to hosted CI without a separately isolated testing environment.
