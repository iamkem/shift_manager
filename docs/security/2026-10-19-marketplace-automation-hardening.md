# ShiftHuế security continuation — 2026-10-19

## Summary

A database-side auto-review gate is now live on Supabase production (`svzywsimibnedhamyhaq`). It monitors newly owned Businesses inside the existing `create_business()` transaction. It does not rely on the web UI, frontend analytics, or a client-supplied IP. The user can still establish a workplace and save draft shifts. Publishing is disallowed when the resulting Business is `restricted`; admin must review and restore through existing trusted-MFA controls.

### Exact production migration history

- **`20261018165850_marketplace_automation_review_gate.sql`** — applied by Supabase MCP as version `20261018165850`.
- **`20261018170457_marketplace_automation_account_age_fix.sql`** — applied as version `20261018170457` after detecting an age-based evasion path.
- Earlier local filenames `20261018180000_...` and `20261019100000_...` did **not** match the Supabase-applied versions and were removed. `supabase migration list --local` and `--linked` now show the same two applied versions (`20261018165850`, `20261018170457`); no extra pending migration remains.

### Gate policy

- Any account with a verified phone passes the new risk gate (the preexisting account and Business limits remain).
- Accounts whose verified email domain matches a private, manually managed incident domain list are held for admin review **even if the account is older than two hours**. Seeded domains: `bbjbinin.mn`, `manornewtech.org`.
- Other unverified-phone accounts are gated when the owner is under two hours old and the 10-minute window contains **at least 5 newly created Auth accounts and 4 new Businesses**. One normal, isolated new owner remains frictionless.
- A cross-account advisory lock serializes Business review transactions across distinct users; earlier per-user locks remain in place.
- Hold action updates `businesses.marketplace_status` to `restricted`, ensures a verification review case, and records a `marketplace_restricted` event with `source: automated_abuse_review`.
- The trigger function and email-domain table are in the `private` schema and unavailable to ordinary app roles.
- Existing admin restoration action remains protected by trusted AAL2 MFA.

### Validation

- Static regression tests: **572 / 572 PASS**; production frontend build **PASS**.
- Docker/Supabase local started successfully. Local migrations were applied through 20261018170457. Local Postgres-only compatibility step was necessary: legacy migration `20261006072306_security_audit_hardening.sql` revokes privileges on `public.rls_auto_enable()`, a production-created function missing from a clean local DB. A harmless `public.rls_auto_enable() RETURNS event_trigger` stub was created in the local DB only before applying pending migrations. Neither production nor historical migration files were altered for this compatibility step.
- **Real local PostgreSQL transaction-based integration test PASS**: `tests/sql/marketplace_automation_e2e.sql` creates seven synthetic Auth accounts, calls Business and shift RPCs with an actual `authenticated` DB role and session `auth.uid`, verifies legitimate first-time publication, rejects a 3-hour-old known-abuse domain, preserves its draft and rejects publication, holds a cross-account burst, creates admin audit events, and rejects untrusted non-admin restoration. All operations run in `BEGIN ... ROLLBACK`. Verified **0 fixture accounts / 0 fixture Businesses persisted**.
- **Real local Auth JWT + HTTP PostgREST smoke PASS**: `node scripts/local-marketplace-auth-smoke.mjs` signs up two local test users, obtains real local Auth sessions (when needed, confirms email via local-only admin API), creates Businesses and shifts via the actual PostgREST RPC endpoints, verifies legitimate publication and public discovery, and verifies known-domain publication hold, draft preservation and public feed exclusion. Test deletes only its own synthetic accounts/Businesses via local Docker PostgreSQL after completion; verified **0** test users and Businesses remain.
- `supabase db lint --local`: **no errors**, four preexisting warnings where analytics `STABLE` functions call volatile authorization operations, unrelated to this change.
- Trigger definition and privilege inspection: trigger active, function not executable by `anon` or `authenticated`, list inaccessible to app roles.
- Historical read-only replay: **29/29** Oct 18 Businesses match the known-domain signal; **23/29** also match the new account-and-Business burst signal; **29/29** account owners were under 2 hours old at Business creation.
- The second migration fixes a bypass: a previously-known abusive domain can no longer escape screening merely by waiting >2h before creating its Business.
- Admin-case read path includes draft cases. The 29 historical incident cases remain draft/restricted; none has `source: automated_abuse_review` because the auto-review trigger was introduced AFTER those Businesses were created. Future trigger-held Businesses receive that event.
- Production after migration: **29** Oct 18 Businesses still `restricted`, all **57** shifts preserved, **0** open shifts in public discovery, **0** additional accounts/Businesses observed after the latest migration at snapshot time.
- Security Advisor post-migration unchanged: `rls_enabled_no_policy` 21 INFO; `anon_security_definer_function_executable` 4 WARN; `authenticated_security_definer_function_executable` 81 WARN; `auth_leaked_password_protection` 1 WARN. These findings require individual evaluation and are not evidence of this abuse path.

### UX changes **local only — not yet deployed to Vercel**

- `BusinessShiftEditor.tsx` and `businessData.ts` now distinguish publication holds from OTP limitations, explain that a draft can be saved, and direct the owner to contact ShiftHuế.

### Limitations / next gate

- **Database-level and HTTP Auth/JWT + PostgREST E2E have now passed on Docker local.** Full browser UI interactions, real email confirmation-link flow through Mailpit, and trusted-admin AAL2 MFA restore E2E have **not** been performed; those remain separate QA coverage. The HTTP test programmatically confirmed test emails through the local admin API when necessary.
- Existing gate does not catch low-rate multi-account churn with fresh, different domains and established (>2h) accounts. Avoid blanket restriction based solely on account age or popular shared email domains. A future trusted edge admission/risk system should bind authentic source-IP data and validate via server-only credentials, then close direct PostgREST mutation RPC access, or it can be bypassed.
- 29 prior spam Businesses are quarantined, but 35 suspicious Auth accounts remain. No deletion or credential/session revocation performed.
- Updated UI copy remains **un-deployed to Vercel**. Do not report a production UI change until it is pushed/deployed and smoke-tested.
- Before broader launch: complete browser + actual email link confirmation and trusted AAL2 admin-review E2E against an isolated local environment, confirm real owner-facing UI copy after deploy, and inspect admin notification workflow. Avoid creating test accounts on production.
- The previous validation Round 3 analytics must exclude the synthetic cohort; do not mistake spam for Product-Market Fit.
