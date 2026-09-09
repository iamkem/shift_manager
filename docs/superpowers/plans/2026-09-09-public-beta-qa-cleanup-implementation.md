# ShiftHuế Public Beta Trust QA and Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove the complete Trust system against normal/adversarial flows, create a user-approved pre-beta environment fingerprint, remove all test marketplace/verification/analytics data without deleting login identities, and admit the first real Business only through the production verification flow.

**Architecture:** Cleanup is a one-time release boundary, not a reusable admin feature. Before any destructive operation, the linked Supabase project is inventoried read-only and the user explicitly confirms that all marketplace rows are still test data; Storage test evidence is removed separately through the Storage API, then a guarded forward SQL migration deletes database test state transactionally and resets Worker aggregates. Public beta starts only after post-cleanup invariants and the first real Business end-to-end smoke pass.

**Tech Stack:** Existing React/TypeScript app, Supabase CLI linked project (`db query`, `db lint`, `storage ls/rm`), Postgres migration, Supabase Auth/Storage, project Node tests.

**Spec:** `docs/superpowers/specs/2026-09-09-public-beta-trust-verification-design.md`

## Global Constraints

- Do not run cleanup until Phone Trust + Business Verification Core + Admin Enforcement plans are complete and manually accepted.
- Preserve `auth.users`, `public.users`, Worker profile identity/content, and intentional Admin capability.
- Reset pre-beta Worker reliability aggregates (`completed_shifts = 0`, `punctuality_rate = null`).
- Delete all then-current marketplace test data, trust feedback, analytics, and pre-beta verification metadata/evidence.
- Do not edit or remove previously-applied migrations.
- Database cleanup is a new forward migration with a release-specific safety fuse.
- Verification Storage objects are deleted through supported Storage APIs, not by deleting `storage.objects` rows directly.
- The safety fuse must support both the actual linked pre-beta environment and a fresh migration replay with zero real users and historical seed fixtures.
- After cleanup, fake/dev fixtures are opt-in and never production auto-seeds.
- First real verified Business must pass the real phone → submit → Admin review → verify → publish flow; no SQL bypass.
- Do not push git unless explicitly requested by the user.

---

## File Structure

- Create `docs/runbooks/public-beta-trust-qa.md` — complete adversarial QA matrix and evidence checklist.
- Create `docs/runbooks/public-beta-release.md` — exact inventory, approval, Storage cleanup, DB cleanup, smoke, rollback/escalation procedure.
- Create at release time `supabase/migrations/20260909120000_public_beta_cleanup.sql` — guarded one-time database cleanup. Its literal expected pre-beta fingerprint is derived from Task 2 immediately before release, as required by the approved spec; it must not be authored earlier from stale counts.
- Do not add a replacement production/dev seed in this release plan; fresh migration replay must end with an empty marketplace. Future opt-in local fixtures are a separate bounded task after beta readiness.

---

### Task 1: Full Trust QA Matrix Before Cleanup

**Files:**
- Create: `docs/runbooks/public-beta-trust-qa.md`

**Interfaces:**
- Consumes all three preceding implementation plans.
- Produces one signed-off QA matrix before destructive cleanup.

- [ ] **Step 1: Write the QA matrix with explicit pass/fail rows**

Include these sections and cases:

**Account/phone**

- logged-out Worker can browse feed;
- unverified account cannot book server-side;
- unverified account cannot create Business server-side;
- unverified account cannot accept Manager invite server-side;
- verified phone passes only the phone gate, not other permissions;
- client cannot spoof phone verified state;
- duplicate phone error does not reveal another account identity.

**Worker trust**

- roster exposes only `phoneVerified` boolean;
- completed/late-cancel/no-show signals remain correct;
- Worker phone string is never returned to Business roster.

**Owner verification**

- Owner can create/submit case;
- Manager cannot submit/alter case;
- pending case is immutable;
- `needs_info` creates a new submission version;
- revoked case requires Admin reopen;
- evidence from another case cannot be attached;
- unsubmitted evidence removal does not rewrite submitted history.

**Admin verification**

- non-Admin denied;
- Admin AAL1 denied review data/mutations;
- Admin AAL2 allowed;
- Admin who manages target Business cannot verify it;
- four pass checks + no critical flag succeeds;
- pending/fail/stale check blocks;
- critical open flag blocks;
- resolved flag no longer blocks;
- verify atomically sets case + Business true;
- under-review atomically makes Business ineligible without deleting bookings;
- revoke blocks publish;
- audit event exists for each mutation.

**Privacy/evidence**

- raw `businesses` select denied to anon/authenticated;
- Worker RPCs still work;
- private contact/evidence unavailable to unrelated users/Managers;
- Admin evidence requires AAL2;
- retention worker deletes due object, keeps metadata/history;
- preservation hold prevents deletion.

**Anti-scam**

- booking confirmation displays no-deposit copy;
- `deposit_request` is accepted Worker report category;
- arbitrary report category still rejected.

- [ ] **Step 2: Run automated baseline**

```bash
npm test
npm run typecheck
npm run build
supabase db lint --linked
```

Expected: all PASS.

- [ ] **Step 3: Execute remote transaction smokes for every server-side row**

Use `supabase db query --linked` and `BEGIN/ROLLBACK` for destructive test calls where feasible. Record only pass/fail and non-sensitive notes in the runbook; do not paste Auth tokens, full phone numbers, or verification document identifiers into git.

- [ ] **Step 4: User manual checkpoint**

Ask the user to manually verify the visible Phone OTP, Owner verification, and Admin review flows. Do not proceed to cleanup until the user explicitly confirms the trust flow is ready for the public-beta cleanup boundary.

- [ ] **Step 5: Commit QA runbook**

```bash
git add docs/runbooks/public-beta-trust-qa.md
git commit -m "docs: add public beta trust qa runbook"
```

---

### Task 2: Capture the Final Linked Pre-Beta Fingerprint

**Files:**
- Create/modify: `docs/runbooks/public-beta-release.md` with procedure only; do not commit sensitive account IDs/count snapshot if it is unnecessary for future operations.

**Interfaces:**
- Produces runtime-only exact user-id set and table counts used to author the cleanup safety fuse.

- [ ] **Step 1: Run one read-only inventory query**

Run:

```bash
supabase db query --linked -o json "
with counts as (
  select 'auth_users' as name, count(*)::bigint as total from auth.users
  union all select 'public_users', count(*) from public.users
  union all select 'worker_profiles', count(*) from public.worker_profiles
  union all select 'businesses', count(*) from public.businesses
  union all select 'business_members', count(*) from public.business_members
  union all select 'business_invites', count(*) from public.business_invites
  union all select 'shifts', count(*) from public.shifts
  union all select 'shift_bookings', count(*) from public.shift_bookings
  union all select 'reviews', count(*) from public.reviews
  union all select 'reports', count(*) from public.reports
  union all select 'analytics_events', count(*) from public.analytics_events
  union all select 'verification_cases', count(*) from public.business_verification_cases
  union all select 'verification_submissions', count(*) from public.business_verification_submissions
  union all select 'verification_evidence', count(*) from public.business_verification_evidence
  union all select 'verification_checks', count(*) from public.business_verification_checks
  union all select 'verification_flags', count(*) from public.business_verification_flags
  union all select 'verification_events', count(*) from public.business_verification_events
)
select jsonb_build_object(
  'counts', (select jsonb_object_agg(name, total order by name) from counts),
  'public_user_ids', (select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from public.users),
  'auth_user_ids', (select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from auth.users),
  'user_roles', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'role', role) order by id), '[]'::jsonb) from public.users),
  'business_ids', (select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from public.businesses),
  'max_business_created_at', (select max(created_at) from public.businesses),
  'max_booking_created_at', (select max(created_at) from public.shift_bookings)
) as pre_beta_fingerprint;
"
```

Keep this output in the current secure terminal/session for authoring the migration. Do not paste user UUIDs into chat/docs unless needed for the release operation.

- [ ] **Step 2: Inspect Storage separately**

Run:

```bash
supabase storage ls --linked -r ss:///business-verification
```

Record only the object count/prefix summary needed to confirm all objects are pre-beta test evidence.

- [ ] **Step 3: Reconfirm no real marketplace data exists**

Show the user the non-sensitive table counts and Business display names/statuses only. Explicitly ask them to confirm that every current Business/shift/booking/verification row is still pre-beta test data.

This approval is a destructive-release gate. If any real user/Business has already entered the marketplace, stop and design a targeted cleanup instead; do not use the broad strategy-B migration.

- [ ] **Step 4: Verify account preservation set**

Confirm that `auth_user_ids` and `public_user_ids` represent exactly the intended preserved login identities, including the dedicated Admin account if already bootstrapped. Any mismatch stops cleanup.

---

### Task 3: Author the Release-Specific Cleanup Migration

**Files:**
- Create: `supabase/migrations/20260909120000_public_beta_cleanup.sql`

**Interfaces:**
- Consumes the exact runtime fingerprint from Task 2.
- Produces a one-time guarded transaction that leaves login identities but zero marketplace state.

**Important runtime-derived requirement:** The approved spec intentionally forbids freezing account counts/IDs before final QA. Therefore the executor must write the migration in this task using the literal UUID arrays and literal table counts printed by Task 2 in the same release session. Do not invent or reuse older values.

- [ ] **Step 1: Encode two allowed preflight modes**

The migration preflight accepts exactly one of:

**Mode A — actual linked pre-beta environment**

- `auth.users` IDs exactly equal the Task-2 captured Auth ID set;
- `public.users` IDs exactly equal the Task-2 captured public ID set;
- every marketplace/verification table count exactly equals its Task-2 captured count;
- every Business ID exactly equals the Task-2 captured Business set;
- no unexpected mismatch between `auth.users` and `public.users` preservation identities.

**Mode B — fresh migration replay**

- zero Auth/public users;
- no non-seed user-created Business data;
- any historical fixed seed Business IDs are limited to the old known fixture IDs from the migration lineage (`11111111-1111-4111-8111-111111111111`, `12222222-2222-4222-8222-222222222222`, `13333333-3333-4333-8333-333333333333`);
- historical seed/no-show shifts/bookings created by old migrations are allowed only insofar as they depend on those seed fixtures and no real users exist.

If neither mode matches exactly, raise:

```sql
raise exception using errcode = 'P0001', message = 'PUBLIC_BETA_CLEANUP_ABORTED';
```

- [ ] **Step 2: Delete test state in dependency-safe order**

Inside the migration transaction, explicitly clear:

```text
analytics_events
business_verification_submission_evidence
business_verification_events
business_verification_flags
business_verification_checks
business_verification_evidence
business_verification_submissions
business_verification_cases
reviews
reports
shift_bookings
shifts
business_invites
business_members
businesses
```

Some rows cascade, but explicit intent makes postconditions reviewable. Do not delete `auth.users`, `public.users`, or `worker_profiles`.

- [ ] **Step 3: Reset Worker aggregates**

```sql
update public.worker_profiles
set completed_shifts = 0,
    punctuality_rate = null,
    updated_at = now();
```

Preserve `school` and `skills`.

- [ ] **Step 4: Add post-cleanup assertions before transaction completes**

Assert all marketplace/trust/analytics table counts are zero and preserved user/profile counts/ID sets remain exactly the preflight-preserved set for Mode A. For Mode B, assert user/profile counts remain zero.

Any failed invariant raises `PUBLIC_BETA_CLEANUP_ASSERTION_FAILED` so the migration rolls back.

- [ ] **Step 5: Static review migration content**

Check manually that the file contains no statement deleting from `auth.users`, `public.users`, or `worker_profiles`, and no `TRUNCATE ... CASCADE` that can reach them.

Run:

```bash
grep -nE 'delete from (auth\.users|public\.users|public\.worker_profiles)|truncate' supabase/migrations/20260909120000_public_beta_cleanup.sql
```

Expected: no dangerous match. The intended `update public.worker_profiles` is allowed.

- [ ] **Step 6: Commit the not-yet-applied migration**

```bash
git add supabase/migrations/20260909120000_public_beta_cleanup.sql
git commit -m "chore: add guarded public beta cleanup"
```

Do not apply it remotely until Task 4 Storage cleanup and the final user go-ahead.

---

### Task 4: Remove Pre-Beta Verification Storage Objects

**Files:**
- No database file changes.

**Interfaces:**
- Uses linked Supabase Storage API only.

- [ ] **Step 1: Re-run Storage listing immediately before deletion**

```bash
supabase storage ls --linked -r ss:///business-verification
```

Compare with Task-2 listing. If new/unrecognized objects appeared after approval, stop and investigate.

- [ ] **Step 2: Final destructive confirmation**

Tell the user that the next command permanently deletes all current objects in the private verification bucket and confirm they are all test evidence.

- [ ] **Step 3: Delete only the verification bucket contents**

```bash
supabase storage rm --linked -r ss:///business-verification
```

Do not delete the bucket itself.

- [ ] **Step 4: Verify bucket contents are empty**

```bash
supabase storage ls --linked -r ss:///business-verification
```

Expected: no test evidence objects.

If deletion partially fails, stop before database cleanup so evidence metadata remains available for reconciliation.

---

### Task 5: Apply Database Cleanup and Prove Clean Invariants

**Files:**
- Migration from Task 3.

- [ ] **Step 1: Re-run the exact read-only fingerprint query from Task 2**

Expected: it still matches the migration's Mode-A literal fingerprint. Any mismatch stops release.

- [ ] **Step 2: Apply the forward migration**

Run:

```bash
supabase db push --linked
```

Expected: migration applies once without `PUBLIC_BETA_CLEANUP_ABORTED`.

- [ ] **Step 3: Run DB lint**

`supabase db lint --linked`

Expected: no errors.

- [ ] **Step 4: Run post-cleanup count query**

```bash
supabase db query --linked -o table "
select 'businesses' as name, count(*) as total from public.businesses
union all select 'business_members', count(*) from public.business_members
union all select 'business_invites', count(*) from public.business_invites
union all select 'shifts', count(*) from public.shifts
union all select 'shift_bookings', count(*) from public.shift_bookings
union all select 'reviews', count(*) from public.reviews
union all select 'reports', count(*) from public.reports
union all select 'analytics_events', count(*) from public.analytics_events
union all select 'verification_cases', count(*) from public.business_verification_cases
union all select 'verification_submissions', count(*) from public.business_verification_submissions
union all select 'verification_evidence', count(*) from public.business_verification_evidence
union all select 'verification_flags', count(*) from public.business_verification_flags
union all select 'verification_events', count(*) from public.business_verification_events;
"
```

Expected: every total is `0`.

- [ ] **Step 5: Prove preserved identities/profile content**

Compare Auth/public user ID sets to Task 2. Query Worker profiles and confirm:

- same intended profile IDs;
- `completed_shifts = 0`;
- `punctuality_rate is null`;
- previously-entered `school`/`skills` are preserved.

- [ ] **Step 6: Run app verification against clean marketplace**

Run `npm test && npm run typecheck && npm run build`, then open production/beta app:

- existing preserved accounts can sign in;
- Worker feed is empty rather than erroring;
- Business area has no fake Business;
- Admin queue has no pre-beta verification case;
- analytics begins from an empty event table.

---

### Task 6: Prove Fresh Migration Replay Ends With an Empty Marketplace

**Files:**
- No new seed files.
- Do not modify historical applied migrations.

**Interfaces:**
- Proves the full migration lineage resolves old seed fixtures into a clean final schema/state without an automatic replacement seed.

- [ ] **Step 1: Start the local Supabase stack**

Run:

```bash
supabase start
```

Expected: local Postgres/Auth/Storage services start successfully.

- [ ] **Step 2: Replay the complete migration lineage**

Run:

```bash
supabase db reset
```

Expected: all migrations, including `20260909120000_public_beta_cleanup.sql`, apply successfully in fresh-replay Mode B.

- [ ] **Step 3: Query final local marketplace counts**

Run:

```bash
supabase db query --local -o table "
select 'businesses' as name, count(*) as total from public.businesses
union all select 'business_members', count(*) from public.business_members
union all select 'business_invites', count(*) from public.business_invites
union all select 'shifts', count(*) from public.shifts
union all select 'shift_bookings', count(*) from public.shift_bookings
union all select 'reviews', count(*) from public.reviews
union all select 'reports', count(*) from public.reports
union all select 'analytics_events', count(*) from public.analytics_events
union all select 'verification_cases', count(*) from public.business_verification_cases;
"
```

Expected: every total is `0`.

- [ ] **Step 4: Confirm no replacement seed exists**

Run:

```bash
find supabase -maxdepth 2 -type f -iname '*seed*' -print
```

Review any existing seed file and confirm it is not automatically invoked by production migration push. Do not add a new fake marketplace seed in this release plan.

---

### Task 7: First Real Business Production Smoke

**Files:**
- No seed SQL or direct verification SQL.

**Interfaces:**
- Exercises the same production APIs/UI real Businesses will use.

- [ ] **Step 1: Use a real non-Admin Owner account with verified phone**

Do not reuse the dedicated Admin account as Owner/Manager.

- [ ] **Step 2: Create the real Business through UI**

Expected:

- Business starts unverified;
- Owner membership created;
- draft shifts allowed;
- publish remains blocked.

- [ ] **Step 3: Submit real verification case through UI**

Use the agreed real Business evidence. Do not SQL-create submission/checks or set `is_verified`.

- [ ] **Step 4: Review using dedicated Admin AAL2 account**

Verify the four hard gates from independent evidence, resolve all flags, and only then use the Admin Verify action.

Expected: case + Business become verified atomically and audit event records Admin/time/decision.

- [ ] **Step 5: Publish the first real shift**

Expected:

- verified Business can publish;
- Worker feed shows the shift and narrow verified badge;
- Worker sees no private Business phone/evidence;
- booking confirmation includes no-deposit copy.

- [ ] **Step 6: Validate analytics/reliability start clean**

Confirm new events/bookings belong to this post-cleanup smoke only. No pre-beta events or completed-shift counters remain.

---

### Task 8: Public Beta Go/No-Go

**Files:**
- Modify: `docs/runbooks/public-beta-release.md` to record the non-sensitive final checklist/status if desired.

- [ ] **Step 1: Final technical verification**

```bash
npm test
npm run typecheck
npm run build
supabase db lint --linked
git status --short
```

Expected: all PASS and no uncommitted secrets/generated artifacts.

- [ ] **Step 2: Confirm release invariants**

- dedicated Admin account exists and TOTP/AAL2 works;
- Admin is not a member of the first real Business;
- verification evidence is private;
- retention worker schedule is active;
- raw Business contacts are not public;
- first real Business passed full verification;
- one real published shift is discoverable;
- no-deposit policy/report category works;
- pre-beta analytics/reliability is zeroed.

- [ ] **Step 3: Start controlled beta rather than broad launch**

Initial operational target from the MVP design:

- approximately 5 real Businesses;
- 20–50 Workers;
- primary metric: completed worker-shifts;
- target milestone: 100 completed worker-shifts before treating the marketplace loop as validated.

- [ ] **Step 4: Do not re-run cleanup**

After the first real marketplace row is created, `public_beta_cleanup` is historical migration lineage only. Any future data correction must be a targeted migration/admin operation; never manually replay the broad delete logic.
