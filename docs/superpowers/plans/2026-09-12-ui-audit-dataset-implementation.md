# Local UI Audit Dataset Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a deterministic, local-only ShiftHuế QA dataset and launch workflow for Phase E UI/copy auditing without repopulating the cleaned remote beta environment.

**Architecture:** A Node runner reads `supabase status -o json`, hard-rejects non-loopback targets, resolves the Docker Postgres container labelled for the local Supabase project, and pipes an idempotent SQL fixture to `psql` inside that container with `ON_ERROR_STOP=1`. The fixture creates deterministic local Auth personas directly in local Postgres (`auth.users` + `auth.identities`) with bcrypt-hashed QA passwords, then inserts the marketplace/trust states. A second runner starts Vite with local-only Supabase environment variables. Static tests enforce safety and state coverage; a Docker-backed smoke proves idempotence and authentication.

**Tech Stack:** Node.js >=20.19, Supabase CLI/local Docker stack, PostgreSQL fixture SQL, Vite/React, Node test runner.

**Spec:** `docs/superpowers/specs/2026-09-12-ui-audit-dataset-design.md`

## Global Constraints

- Never seed the linked/remote Supabase project.
- Never add UI audit fixtures to `supabase/migrations` or automatic `seed.sql`.
- Do not modify `.env` to switch environments.
- All QA identities and credentials are fake/local-only.
- Runner must validate loopback API and DB hosts before any mutation.
- Use deterministic IDs and idempotent upserts so repeated `npm run qa:seed` is safe.
- Do not push git unless explicitly requested.

---

### Task 1: Safety contract and package entry points

**Files:**
- Create: `tests/ui-audit-dataset.test.ts`
- Modify: `package.json`
- Create: `scripts/seed-ui-audit.mjs`
- Create: `scripts/dev-ui-audit.mjs`

**Interfaces:**
- Produces: `npm run qa:seed`, `npm run qa:dev`.
- Produces runner helper behavior: reject any non-loopback `API_URL` or `DB_URL` with `QA_LOCAL_ONLY`.

- [ ] **Step 1: Write failing safety tests**

Assert that:
- package scripts `qa:seed` and `qa:dev` exist;
- both runners reference `supabase status -o json`;
- seed runner contains `--local` and never contains `--linked`;
- both runners reject non-loopback hosts using `QA_LOCAL_ONLY`;
- no committed runner contains the linked production project ref or production URL.

- [ ] **Step 2: Run test and confirm RED**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: FAIL because runners/scripts do not exist.

- [ ] **Step 3: Implement minimal local-status helpers and package scripts**

`seed-ui-audit.mjs` and `dev-ui-audit.mjs` parse JSON from `supabase status -o json`, validate `API_URL` and `DB_URL` via `URL`, and accept only `localhost`, `127.0.0.1`, or `::1`.

Package scripts:

```json
"qa:seed": "node scripts/seed-ui-audit.mjs",
"qa:dev": "node scripts/dev-ui-audit.mjs"
```

- [ ] **Step 4: Run test and confirm GREEN**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: PASS for Task-1 assertions.

---

### Task 2: Deterministic Auth personas

**Files:**
- Modify: `scripts/seed-ui-audit.mjs`
- Modify: `tests/ui-audit-dataset.test.ts`

**Interfaces:**
- Produces fixed local Auth UUID/email personas: `qa.worker@shifthue.local`, `qa.worker-unverified@shifthue.local`, `qa.owner@shifthue.local`, `qa.manager@shifthue.local`, `qa.admin@shifthue.local`.
- Uses only local SQL; no service-role token/API call is needed.

- [ ] **Step 1: Add failing persona tests**

Assert the fixture defines all five emails, deterministic UUIDs, a shared local-only password hash source, verified-phone rows for Worker/Owner/Manager, and an unverified-phone persona.

- [ ] **Step 2: Run and confirm RED**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: FAIL on missing persona definitions/Admin API behavior.

- [ ] **Step 3: Implement local Auth rows inside the SQL fixture**

Insert/upsert the five fixed `auth.users` rows using `crypt('ShiftHue-QA-2026!', gen_salt('bf'))`, fake local-only phones, confirmed email timestamps, and confirmed phone timestamps except for the unverified Worker. Insert/upsert matching `auth.identities` rows for provider `email`. Existing `on_auth_user_created` creates public user/profile rows on first insert; the fixture then normalizes public roles/profile content.

- [ ] **Step 4: Run and confirm GREEN**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: PASS.

---

### Task 3: UI audit SQL fixture

**Files:**
- Create: `supabase/fixtures/ui-audit.sql`
- Modify: `tests/ui-audit-dataset.test.ts`

**Interfaces:**
- Consumes fixed persona UUIDs/emails from Task 2.
- Produces deterministic local Businesses, memberships, invites, shifts, bookings, reviews/reports, verification cases/submissions/checks/flags/events.

- [ ] **Step 1: Add failing coverage tests**

Assert fixture contains:
- five QA Businesses and verification statuses `verified`, `pending`, `needs_info`, `under_review`, `revoked`;
- shift statuses `draft`, `open`, `filled`, `in_progress`, `completed`, `cancelled`;
- booking statuses `booked`, `confirmed`, `checked_in`, `completed`, `cancelled`, `no_show`;
- a late cancellation row;
- `deposit_request` report;
- `good`, `okay`, and `problem` review sentiments;
- pending and expired invites;
- owner + manager memberships;
- four verification check keys and open/resolved flags.

Also assert the fixture is under `supabase/fixtures`, not `supabase/migrations`.

- [ ] **Step 2: Run and confirm RED**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: FAIL because fixture is absent.

- [ ] **Step 3: Implement deterministic idempotent SQL**

The fixture first deletes rows belonging only to the fixed QA Business/shift/case IDs in dependency-safe order, preserving unrelated local data. It then upserts public user roles/profiles and inserts the complete QA state using fixed UUIDs and `now()`-relative timestamps. Verification fake evidence uses local fake storage paths only and no production file.

- [ ] **Step 4: Run and confirm GREEN**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: PASS.

---

### Task 4: Wire seed and local dev runners

**Files:**
- Modify: `scripts/seed-ui-audit.mjs`
- Modify: `scripts/dev-ui-audit.mjs`
- Modify: `tests/ui-audit-dataset.test.ts`

**Interfaces:**
- `qa:seed` resolves the local `supabase_db_*` container by Docker label and pipes `supabase/fixtures/ui-audit.sql` to `psql -U postgres -d postgres -v ON_ERROR_STOP=1`; Auth personas are part of that SQL fixture.
- `qa:dev` starts `vite` with `VITE_SUPABASE_URL=API_URL` and `VITE_SUPABASE_ANON_KEY=PUBLISHABLE_KEY || ANON_KEY` in the child environment.

- [ ] **Step 1: Add failing runner integration tests**

Assert seed runner invokes the fixture through Supabase local CLI and dev runner passes local env without writing `.env`.

- [ ] **Step 2: Run and confirm RED**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: FAIL on missing invocation behavior.

- [ ] **Step 3: Implement runners**

Use `child_process.spawnSync`/`spawn` with argument arrays rather than shell interpolation. Propagate nonzero exit codes. Never print service-role credentials.

- [ ] **Step 4: Run and confirm GREEN**

Run: `node --test tests/ui-audit-dataset.test.ts`
Expected: PASS.

---

### Task 5: Local Docker smoke and idempotence

**Files:**
- Create: `docs/runbooks/ui-audit-dataset.md`
- Modify: `tests/ui-audit-dataset.test.ts` only if smoke exposes a testable defect.

**Interfaces:**
- Verifies the user-facing E0 workflow against the already-running local Supabase stack.

- [ ] **Step 1: Reset fresh local DB**

Run: `supabase db reset`
Expected: complete migration replay, empty marketplace.

- [ ] **Step 2: Seed once**

Run: `npm run qa:seed`
Expected: success with five Auth QA personas and deterministic dataset.

- [ ] **Step 3: Read back coverage counts/states**

Query local DB for persona count, Business verification states, shift/booking statuses, invites, reviews/reports, and Admin role. Expected: every required state exists.

- [ ] **Step 4: Seed a second time**

Run: `npm run qa:seed`
Expected: success and same deterministic counts; no duplicate-key errors.

- [ ] **Step 5: Verify local Auth seed material**

Query local Auth rows and confirm all five QA accounts have bcrypt hashes matching the shared QA password, all have confirmed email identities, and only `qa.worker-unverified@shifthue.local` has `phone_confirmed_at is null`. The coding harness may block direct credential-flow HTTP commands; the first E1 manual checkpoint must sign in through `qa:dev` with Worker and Owner before UI audit proceeds.

- [ ] **Step 6: Write local QA runbook**

Document commands, persona emails/shared local password, role/purpose, reset/reseed instructions, and explicit warning that E0 is local-only.

---

### Task 6: Final verification and remote-clean invariant

**Files:**
- No feature files beyond prior tasks.

**Interfaces:**
- Proves E0 did not contaminate the linked beta project.

- [ ] **Step 1: Run full project gate**

Run:

```bash
npm test
npm run typecheck
npm run build
supabase db lint --linked --level error --fail-on error
```

Expected: all PASS.

- [ ] **Step 2: Read-only linked remote counts**

Verify Businesses, shifts, bookings, and verification cases remain zero, and verify no QA fixture Auth IDs/Business IDs/shift IDs/analytics rows exist remotely. Legitimate post-cleanup analytics from normal app usage may be nonzero.

- [ ] **Step 3: Review git diff/status**

Expected: only E0 fixture/runners/tests/docs/package changes; no secrets, local generated files, or `.env` modifications.

- [ ] **Step 4: Commit E0**

Commit locally with a concise message. Do not push.
