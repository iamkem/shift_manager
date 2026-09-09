# ShiftHuế Admin Verification, Enforcement, and Privacy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a dedicated MFA-protected ShiftHuế Admin a manual review workspace that can verify, re-review, or revoke Business eligibility only when server-side hard gates pass, while tightening private Business/evidence access and adding the beta anti-scam policy.

**Architecture:** `public.users.role = 'admin'` remains the system capability, but verification reads/mutations require an `aal2` session and server authorization. Admin review RPCs operate on the verification case subsystem, atomically synchronize `businesses.is_verified`, and append immutable events; Worker-facing data remains narrow RPC output with private contacts/evidence withheld. A privileged scheduled Edge Function removes due verification blobs without deleting audit metadata.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Supabase Auth MFA, Supabase Postgres/RPC/RLS, Supabase Storage, Supabase Edge Functions, Node test runner.

**Spec:** `docs/superpowers/specs/2026-09-09-public-beta-trust-verification-design.md`

## Global Constraints

- Dedicated Admin account is separate from real Business Owner accounts in public beta.
- No self-promotion API/UI to Admin.
- Verification review data/evidence is accessible only to authorized Admin at strong auth level.
- An Admin who is Owner/Manager of the target Business cannot verify/re-verify it.
- Four reviewer checks must all pass; fifth safety gate is derived from no open critical flag.
- Normal clients cannot directly set `businesses.is_verified`.
- `under_review` immediately sets `businesses.is_verified = false` without deleting existing history/bookings.
- Worker-facing verified badge is narrow and is not a safety guarantee.
- Worker never needs to transfer money/deposit to receive a ShiftHuế shift.
- Private Business contact phone/email and verification files must not leak through raw table grants or Worker RPCs.
- Admin evidence cleanup is idempotent and deletes only due rows selected by server policy.
- Do not push git unless explicitly requested by the user.

---

## File Structure

- Create `src/domain/adminVerification.ts` — Admin case/check/flag/action models and pure eligibility/presentation helpers.
- Create `src/data/adminVerificationData.ts` — Admin RPC, MFA, and evidence-preview adapter.
- Create `src/components/AdminMfaGate.tsx` — TOTP enrollment/challenge gate.
- Create `src/components/AdminBusinessVerificationList.tsx` — `/admin/businesses` queue.
- Create `src/components/AdminBusinessVerificationCase.tsx` — case review detail.
- Create `src/components/AdminVerificationChecks.tsx` — four evidence checks + derived safety gate.
- Create `src/components/AdminVerificationFlags.tsx` — red-flag management.
- Modify `src/App.tsx` — Admin context/routes/data/actions.
- Modify `src/lib/supabase.ts` — MFA Auth methods.
- Modify `src/styles.css` — Admin review UI.
- Create `tests/admin-verification.test.ts` — pure hard-gate/action/UI presentation behavior.
- Create `tests/admin-verification-data.test.ts` — row/payload mappings; client cannot send server-owned verification state.
- Create migration `supabase/migrations/20260909106000_admin_business_verification.sql` — Admin capability/AAL2 helpers, queue/detail reads, and Admin evidence access.
- Create migration `supabase/migrations/20260909107000_admin_business_verification_mutations.sql` — checks, flags, verify/review/revoke/reopen transitions.
- Create migration `supabase/migrations/20260909108000_trust_privacy_hardening.sql` — raw Business grants and Worker phone-verified signal.
- Create migration `supabase/migrations/20260909109000_pre_shift_safety_reports.sql` — no-deposit report category plus safe Worker pre-shift reporting.
- Create migration `supabase/migrations/20260909110000_verification_evidence_retention.sql` — service-only due-evidence claim/mark RPCs.
- Create `supabase/functions/cleanup-business-verification-evidence/index.ts` — privileged retention worker.
- Create `docs/runbooks/admin-verification-beta.md` — dedicated Admin bootstrap, MFA, retention schedule, incident/review checklist.

---

### Task 1: Admin Verification Domain Contract

**Files:**
- Create: `src/domain/adminVerification.ts`
- Test: `tests/admin-verification.test.ts`

**Interfaces:**
- Produces: `VerificationCheckKey`, `VerificationCheckStatus`, `VerificationFlagSeverity`, `VerificationFlagStatus`.
- Produces: `AdminVerificationListItem`, `AdminVerificationCaseDetail`.
- Produces: `getVerificationEligibility(detail): { eligible: boolean; blockers: string[] }` for UI guidance only.
- Produces: `getAdminVerificationActions(status)` for UI action visibility only.

Use exact check keys:

```ts
export type VerificationCheckKey =
  | 'business_exists'
  | 'contact_identity'
  | 'representation_right'
  | 'location_exists'

export type VerificationCheckStatus = 'pending' | 'pass' | 'fail'
export type VerificationFlagSeverity = 'warning' | 'critical'
export type VerificationFlagStatus = 'open' | 'resolved'
```

- [ ] **Step 1: Write failing eligibility tests**

```ts
assert.deepEqual(getVerificationEligibility(allPassNoFlags), { eligible: true, blockers: [] })
assert.equal(getVerificationEligibility(withPendingCheck).eligible, false)
assert.equal(getVerificationEligibility(withFailCheck).eligible, false)
assert.equal(getVerificationEligibility(withOpenCriticalFlag).eligible, false)
assert.equal(getVerificationEligibility(withResolvedCriticalFlag).eligible, true)
```

Test UI action rules:

- `pending` → request info, reject, verify;
- `needs_info` → no verify until new pending submission exists;
- `verified` → under review, revoke;
- `under_review` → verify/revoke/request info;
- `revoked` → reopen;
- `rejected` → historical/no mutation except normal new Owner re-submit path.

- [ ] **Step 2: Run focused test**

Run: `node --test tests/admin-verification.test.ts`

Expected: FAIL because the domain file does not exist.

- [ ] **Step 3: Implement pure models/helpers**

Keep an explicit warning in code comments and naming that `getVerificationEligibility()` is a presentation helper only; backend eligibility remains authoritative.

- [ ] **Step 4: Run tests**

Run: `node --test tests/admin-verification.test.ts && npm test`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/adminVerification.ts tests/admin-verification.test.ts
git commit -m "feat: add admin verification domain contract"
```

---

### Task 2: Admin Capability, AAL2, and Case Read APIs

**Files:**
- Create: `supabase/migrations/20260909106000_admin_business_verification.sql`

**Interfaces:**
- Produces: `public.get_admin_context() returns table (is_admin boolean, aal text, can_review_verification boolean)`.
- Produces internal helper: `public.require_verification_admin_aal2() returns void`.
- Produces: `public.get_admin_business_verification_cases()` returning queue rows with exact snake_case fields listed in Step 3.
- Produces: `public.get_admin_business_verification_case(p_case_id uuid) returns jsonb` with the exact top-level keys listed in Step 4.

- [ ] **Step 1: Implement safe Admin context**

`get_admin_context()` is executable by authenticated users and returns only self-context:

```text
is_admin boolean
aal text
can_review_verification boolean
```

`is_admin` derives from the caller's `public.users.role = 'admin'`. `aal` derives from `auth.jwt() ->> 'aal'`. `can_review_verification = is_admin and aal = 'aal2'`.

No Business/evidence data is returned to non-Admin callers.

- [ ] **Step 2: Implement strong Admin helper**

```sql
create or replace function public.require_verification_admin_aal2()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role = 'admin'
  ) then
    raise exception using errcode = 'P0001', message = 'ADMIN_ACCESS_DENIED';
  end if;

  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception using errcode = 'P0001', message = 'ADMIN_MFA_REQUIRED';
  end if;
end;
$$;
```

Do not grant this helper to normal clients directly; other security-definer functions call it internally.

- [ ] **Step 3: Implement Admin queue read**

`get_admin_business_verification_cases()` calls the helper and returns narrow queue rows with these exact fields:

```text
case_id uuid
business_id uuid
business_name text
business_address text
case_status text
latest_submitted_at timestamptz
owner_display_name text
owner_phone_verified boolean
open_report_count integer
has_open_deposit_report boolean
created_at timestamptz
updated_at timestamptz
```

`open_report_count` and `has_open_deposit_report` count only unresolved/open reports where the report target is the Business represented by the booking's shift.

Do not return evidence paths in the queue.

- [ ] **Step 4: Implement Admin case detail JSON**

The detail RPC calls the helper and returns one JSON object with these exact top-level keys:

```ts
{
  case: {
    id, businessId, status, currentSubmissionId, decisionNote,
    verifiedAt, verifiedBy, createdAt, updatedAt
  },
  business: { id, name, address, contactName, contactPhone },
  owner: { id, displayName, email, phoneMasked, phoneVerified },
  submissions: [],
  evidence: [],
  checks: [],
  flags: [],
  events: [],
  reports: []
}
```

Nested objects use camelCase JSON keys so the client mapper has one stable contract. `submissions` contains all immutable snapshots. `evidence` contains id, kind, storagePath, sensitive flag, created/delete/deleted times, and linked submission IDs for non-deleted metadata. `checks` contains check key/status/submission id/evidence note/reviewer name/time. `flags` contains flag type/severity/status/note/resolution metadata. `events` contains event type/actor display name/payload/time. `reports` contains report id, booking id, shift title, booking status, reporter display name, category, details, report status, and created time; it does not expose reporter phone/email.

Do not include raw Auth tokens, passwords, or full identity-document values not already present as intentionally stored form data.

- [ ] **Step 5: Add Admin Storage read policy**

Allow `SELECT` on `storage.objects` for bucket `business-verification` only when:

- authenticated caller role is Admin;
- JWT AAL is `aal2`.

Admin does not need broad upload/delete through browser UI.

- [ ] **Step 6: Apply/lint and remote permission smoke**

Run `supabase db lint --linked` after apply.

Prove:

- Worker/Owner/Manager cannot read Admin queue/detail;
- Admin at AAL1 gets `ADMIN_MFA_REQUIRED`;
- Admin at AAL2 can read queue/detail;
- Admin AAL1 cannot create signed evidence preview due Storage policy;
- Admin AAL2 can read only verification bucket objects.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260909106000_admin_business_verification.sql
git commit -m "feat: add mfa protected admin verification reads"
```

---

### Task 3: Server-Side Review Mutations and Atomic Verification

**Files:**
- Create: `supabase/migrations/20260909107000_admin_business_verification_mutations.sql`.

**Interfaces:**
- Produces: `set_business_verification_check(p_case_id uuid, p_check_key text, p_status text, p_evidence_note text) returns void`.
- Produces: `create_business_verification_flag(p_case_id uuid, p_flag_type text, p_severity text, p_note text) returns uuid`.
- Produces: `resolve_business_verification_flag(p_flag_id uuid, p_note text) returns void`.
- Produces: `request_business_verification_info(p_case_id uuid, p_note text) returns void`.
- Produces: `reject_business_verification(p_case_id uuid, p_note text) returns void`.
- Produces: `verify_business_verification(p_case_id uuid, p_note text) returns void`.
- Produces: `put_business_verification_under_review(p_case_id uuid, p_note text) returns void`.
- Produces: `revoke_business_verification(p_case_id uuid, p_note text) returns void`.
- Produces: `reopen_business_verification(p_case_id uuid, p_note text) returns void`.

- [ ] **Step 1: Implement check mutation**

Rules:

1. require Admin AAL2;
2. case must have a current submission;
3. check key is one of four defined keys;
4. status is `pass` or `fail` for Admin mutation;
5. non-empty concise evidence/source note required;
6. write is bound to `current_submission_id`;
7. append event recording old/new status and check key, not sensitive document contents.

- [ ] **Step 2: Implement flags**

Allowed flag types:

```text
identity_mismatch
representation_unclear
location_mismatch
suspicious_document
deposit_request
brand_impersonation
duplicate_business_claim
other
```

Creating/resolving a flag requires note and appends event. `critical/open` is the authoritative safety blocker.

- [ ] **Step 3: Implement request-info/reject actions**

`request_business_verification_info()`:

- valid from `pending` or `under_review`;
- requires non-empty reason;
- sets status `needs_info` and decision note;
- if Business was previously verified/under review, keep `businesses.is_verified = false`;
- append event.

`reject_business_verification()`:

- valid from `pending`/`needs_info`;
- sets `rejected`, `businesses.is_verified = false`;
- clears any case evidence preservation hold created by a prior review and schedules all non-deleted case evidence for retention: identity `now()+7 days`, other evidence `now()+30 days`;
- append event.

- [ ] **Step 4: Implement Verify as one transaction**

`verify_business_verification()` must:

1. require Admin AAL2;
2. lock case + Business;
3. reject if caller is Owner/Manager of target Business with `ADMIN_SELF_VERIFICATION_DENIED`;
4. require status `pending` or `under_review`;
5. require current submission;
6. require four check rows bound to that exact current submission and all `pass`;
7. require zero open critical flags;
8. set case `verified`, `verified_at=now()`, `verified_by=auth.uid()`, decision note;
9. set `businesses.is_verified = true`;
10. clear case evidence preservation holds and set new retention deadlines for all non-deleted case evidence (identity `now()+7 days`, other evidence `now()+30 days`);
11. append `verified`/`reverified` event;
12. commit atomically.

Any failed condition aborts all writes.

- [ ] **Step 5: Implement under-review/revoke/reopen**

`put_business_verification_under_review()` valid only from `verified`; immediately sets Business false, sets `preservation_hold = true` on every non-deleted evidence row for the case, and appends reason. The hold prevents a previously scheduled 7/30-day deletion from racing an active investigation.

`revoke_business_verification()` valid from `verified` or `under_review`; sets Business false, status revoked, clears preservation holds, resets each non-deleted evidence row to a new 7/30-day retention deadline from the revocation decision, and appends event.

`reopen_business_verification()` requires Admin AAL2 and valid `revoked`; sets status `needs_info`, Business false, stores explicit request note, and appends event. Reopening does not resurrect already-deleted files; if retained evidence is still present, set `preservation_hold = true` until the reopened review reaches a new final decision. Owner can then submit a new immutable version through the core plan.

- [ ] **Step 6: Remote adversarial smoke tests**

Use transactions and prove:

- missing/pending/fail check blocks verify;
- stale-submission check blocks verify;
- open critical flag blocks verify;
- resolved critical flag no longer blocks when all four checks pass;
- Manager/Owner/non-Admin cannot mutate review;
- Admin AAL1 cannot mutate review;
- Admin who manages target Business cannot verify it;
- successful verify atomically sets case + Business true;
- under-review atomically sets Business false while bookings remain;
- revoked Business cannot publish;
- Admin reopen is required before revoked Owner may submit again.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260909107000_admin_business_verification_mutations.sql
git commit -m "feat: enforce business verification decisions"
```

---

### Task 4: Admin MFA Client and Gate

**Files:**
- Modify: `src/lib/supabase.ts`
- Create: `src/data/adminVerificationData.ts`
- Create: `src/components/AdminMfaGate.tsx`
- Test: `tests/admin-verification-data.test.ts`

**Interfaces:**
- Produces: `fetchAdminContext()`.
- Produces: `getMfaState()`.
- Produces: `enrollAdminTotp()`.
- Produces: `challengeAndVerifyAdminTotp(factorId, code)`.

- [ ] **Step 1: Write failing pure adapter tests**

Test mapping:

```ts
mapAdminContextRow({ is_admin: true, aal: 'aal1', can_review_verification: false })
// -> { isAdmin: true, aal: 'aal1', canReviewVerification: false }
```

Test stable error copy for `ADMIN_ACCESS_DENIED`, `ADMIN_MFA_REQUIRED`, invalid MFA code.

- [ ] **Step 2: Run focused test**

Run: `node --test tests/admin-verification-data.test.ts`

Expected: FAIL.

- [ ] **Step 3: Extend minimal Supabase Auth MFA types**

Type only methods used by the app under `auth.mfa`:

- `listFactors()`;
- `getAuthenticatorAssuranceLevel()`;
- `enroll({ factorType: 'totp', friendlyName: 'ShiftHuế Admin' })`;
- `challenge({ factorId })`;
- `verify({ factorId, challengeId, code })`;
- `unenroll()` is not required in beta Admin UI.

- [ ] **Step 4: Implement MFA adapter**

`getMfaState()` returns verified TOTP factors and current/next AAL. `enrollAdminTotp()` returns factor id + QR/secret fields from Supabase for one-time setup. `challengeAndVerifyAdminTotp()` performs challenge then verify and returns after the session reaches AAL2.

- [ ] **Step 5: Implement `AdminMfaGate`**

States:

- non-Admin → render safe `Không có quyền quản trị`;
- Admin no verified TOTP → enrollment QR + code input;
- Admin with factor but AAL1 → challenge code input;
- Admin AAL2 → render children.

Do not show Business evidence before AAL2.

- [ ] **Step 6: Run tests/build**

Run: `npm test && npm run typecheck && npm run build`.

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/supabase.ts src/data/adminVerificationData.ts src/components/AdminMfaGate.tsx tests/admin-verification-data.test.ts
git commit -m "feat: add admin mfa verification gate"
```

---

### Task 5: Admin Verification Data Adapter and Workspace UI

**Files:**
- Modify: `src/data/adminVerificationData.ts`
- Create: `src/components/AdminBusinessVerificationList.tsx`
- Create: `src/components/AdminBusinessVerificationCase.tsx`
- Create: `src/components/AdminVerificationChecks.tsx`
- Create: `src/components/AdminVerificationFlags.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Test: `tests/admin-verification-data.test.ts`
- Test: `tests/admin-verification.test.ts`

**Interfaces:**
- Produces client methods mirroring every Admin RPC from Tasks 2–3.
- Adds routes `/admin/businesses` and `/admin/businesses/:caseId`.

- [ ] **Step 1: Write failing mapping/payload tests**

Assert review mutation payloads contain only:

- case/flag ids;
- check key/status;
- concise note;
- flag type/severity.

Client payload must never contain:

- `business_verified`;
- `verified_by`;
- arbitrary reviewer identity;
- target Business member-role overrides.

- [ ] **Step 2: Run focused data/domain tests**

Run: `node --test tests/admin-verification-data.test.ts tests/admin-verification.test.ts`.

Expected: FAIL until adapter helpers exist.

- [ ] **Step 3: Implement queue UI**

Queue groups by useful status and shows:

- Business name/address;
- Owner display name;
- phone verified indicator;
- latest submission time;
- status;
- open Worker report count and a prominent deposit-request risk indicator when present.

No trust score.

- [ ] **Step 4: Implement case review UI**

Show:

- Business/contact context;
- account phone verified state separately from Business contact phone;
- immutable submissions/evidence;
- signed private evidence preview with short TTL (use 300 seconds);
- four reviewer checks;
- derived `Không có red flag nghiêm trọng chưa xử lý` status;
- flags;
- open/recent Worker reports for this Business so Admin can investigate a safety report and then deliberately create/resolve flags or move the Business under review;
- audit timeline.

Every pass/fail check requires an evidence/source note before submit.

- [ ] **Step 5: Implement Admin decisions with confirm modal**

Verify confirm summarizes four pass checks + derived safety pass and explains that the Business can publish after confirmation. Under-review/revoke dialogs require reason and explain that existing history/bookings are preserved.

Refresh queue/case/Worker feed/selected Business memberships after relevant mutations so UI does not retain stale verified state.

- [ ] **Step 6: Wire Admin route visibility**

Fetch `get_admin_context()` after session readiness. Show `Quản trị` navigation only when `isAdmin`. Direct route still relies on `AdminMfaGate` + server authorization.

- [ ] **Step 7: Automated/manual verification**

Run `npm test && npm run typecheck && npm run build`.

Manual checkpoint:

- dedicated Admin enrolls/challenges TOTP;
- AAL2 queue loads;
- evidence preview works only after MFA;
- pending check visibly blocks Verify;
- open critical flag visibly blocks Verify;
- verify/review/revoke copy is clear on mobile/desktop.

- [ ] **Step 8: Commit**

```bash
git add src/App.tsx src/data/adminVerificationData.ts src/components/AdminBusinessVerificationList.tsx src/components/AdminBusinessVerificationCase.tsx src/components/AdminVerificationChecks.tsx src/components/AdminVerificationFlags.tsx src/styles.css tests/admin-verification-data.test.ts tests/admin-verification.test.ts
git commit -m "feat: add admin business verification workspace"
```

---

### Task 6: Privacy Hardening and Worker Verified-Phone Signal

**Files:**
- Create: `supabase/migrations/20260909108000_trust_privacy_hardening.sql`
- Modify: `src/data/businessData.ts`
- Test: `tests/business-data.test.ts`

**Interfaces:**
- Revokes raw `businesses` client SELECT.
- Extends Business roster with `worker_phone_verified boolean` only; never returns Worker phone.

- [ ] **Step 1: Write failing roster mapping test**

Add `worker_phone_verified: true` to a roster row fixture and assert mapped Worker contains:

```ts
phoneVerified: true
```

No phone string is present in `BusinessRosterWorker`.

- [ ] **Step 2: Run focused test**

Run: `node --test tests/business-data.test.ts`.

Expected: FAIL until type/mapping changes.

- [ ] **Step 3: Harden raw Business table privileges**

Forward migration:

```sql
revoke select on table public.businesses from anon, authenticated;
```

Keep narrow security-definer RPCs (`get_open_shifts`, `get_my_businesses`, Business verification context, Admin detail) as supported read paths. Do not re-grant broad column access.

- [ ] **Step 4: Extend latest roster RPC safely**

Drop/recreate the latest `get_business_shift_roster()` signature to add only:

```sql
(au.phone_confirmed_at is not null and nullif(au.phone, '') is not null) as worker_phone_verified
```

Join `auth.users au` by worker id inside the security-definer RPC. Do not return `au.phone`.

- [ ] **Step 5: Update client model**

Add `phoneVerified: boolean` to `BusinessRosterWorker` and map the new boolean.

- [ ] **Step 6: Apply/lint and remote privilege smoke**

Prove:

- anon/auth cannot raw-select `businesses`;
- Worker feed still works through RPC;
- Business dashboard still works through RPC;
- roster exposes boolean only, not phone;
- verification Owner/Admin private contact RPCs still work under their authorization.

- [ ] **Step 7: Run all tests/build and commit**

Run: `npm test && npm run typecheck && npm run build && supabase db lint --linked`.

Commit:

```bash
git add supabase/migrations/20260909108000_trust_privacy_hardening.sql src/data/businessData.ts tests/business-data.test.ts
git commit -m "feat: harden business contact privacy"
```

---

### Task 7: Anti-Deposit Policy in Booking and Reports

**Files:**
- Modify: `src/components/BookingModal.tsx`
- Modify: `src/domain/trust.ts`
- Modify: `tests/trust.test.ts`
- Create: `supabase/migrations/20260909109000_pre_shift_safety_reports.sql` redefining Worker report eligibility and allowed categories.
- Modify: `src/App.tsx` to expose Worker report action before completion while keeping reviews completion-only.

**Interfaces:**
- Adds Worker→Business report category `deposit_request` with Vietnamese label `Yêu cầu chuyển tiền / đặt cọc`.

- [ ] **Step 1: Write failing trust-domain test**

Assert:

```ts
assert.ok(getReportOptions('worker').some((option) =>
  option.value === 'deposit_request' && option.label === 'Yêu cầu chuyển tiền / đặt cọc'
))
assert.equal(validateReportInput({
  side: 'worker', bookingStatus: 'completed', category: 'deposit_request'
}), null)
```

- [ ] **Step 2: Run focused test**

Run: `node --test tests/trust.test.ts`.

Expected: FAIL until category is added.

- [ ] **Step 3: Add Worker-facing trust/safety copy**

In `BookingModal.tsx`, near the commitment warning, add concise non-alarming copy:

`Bạn không cần trả tiền hoặc đặt cọc để nhận ca trên ShiftHuế.`

Do not imply ShiftHuế handles payroll.

In the Worker shift-detail workplace area in `src/App.tsx`, when `business.isVerified` is true, show the narrow badge explanation:

`ShiftHuế đã kiểm tra thông tin nơi làm việc và quyền quản lý của tài khoản tuyển dụng.`

Keep the feed card compact; the detail page is the canonical explanation. Do not use language that guarantees future safety or payment.

- [ ] **Step 4: Make Worker safety reporting available before shift completion**

Keep review eligibility unchanged (`completed` only), but change Worker report eligibility so an existing Worker booking may report a problem before or after the shift. `getTrustActionState()` must therefore expose `canReport` independently from `canReview`.

In `src/App.tsx`, show a `Báo vấn đề` action for Worker bookings whenever `canReport` is true, not only inside the completed-only feedback block. Completed bookings continue to show both review and report controls; active/cancelled/no-show bookings show report only.

This is required because a deposit scam normally occurs before the Worker completes the shift.

- [ ] **Step 5: Update server Worker report rules**

Latest Worker-side allowed categories become:

```sql
array['unpaid', 'work_mismatch', 'safety', 'behavior', 'deposit_request', 'other']
```

For `p_actor_side = 'worker'`, remove the blanket `booking.status = 'completed'` requirement and allow a report for any existing booking owned by the Worker, still limited by the unique one-report-per-booking rule. For `p_actor_side = 'business'`, preserve completed-only reporting and all existing authorization rules.

Update the pure domain validator so Worker reports follow the same rule, while Business reports remain completion-only.

- [ ] **Step 6: Run/apply/smoke**

Run unit/type/build, apply `20260909109000_pre_shift_safety_reports.sql`, lint linked DB, then transaction-smoke:

- a booked/confirmed Worker can submit `deposit_request`;
- a Worker cannot report another Worker's booking;
- duplicate report remains blocked;
- Business-side report on a non-completed booking remains blocked;
- invalid custom category remains rejected.

- [ ] **Step 7: Commit**

```bash
git add src/App.tsx src/components/BookingModal.tsx src/domain/trust.ts tests/trust.test.ts supabase/migrations/20260909109000_pre_shift_safety_reports.sql
git commit -m "feat: add pre shift safety reporting"
```

---

### Task 8: Verification Evidence Retention Worker

**Files:**
- Create: `supabase/functions/cleanup-business-verification-evidence/index.ts`
- Create: `supabase/migrations/20260909110000_verification_evidence_retention.sql` with service-only claim/mark RPCs.
- Create: `docs/runbooks/admin-verification-beta.md`

**Interfaces:**
- Produces service-only `claim_due_business_verification_evidence(p_limit int)` returning `id, storage_path` for rows where due, not deleted, no hold, and not actively claimed.
- Produces service-only `mark_business_verification_evidence_storage_deleted(p_evidence_id uuid)`.
- Adds `cleanup_claimed_at timestamptz` and `cleanup_attempts integer not null default 0` to evidence metadata so concurrent/retried workers remain idempotent.
- Edge Function deletes only those claimed objects from `business-verification` bucket.

- [ ] **Step 1: Add service-only DB functions**

In `20260909110000_verification_evidence_retention.sql`, add the claim columns above. Implement `claim_due_business_verification_evidence()` with a CTE using `FOR UPDATE SKIP LOCKED`; select rows satisfying:

```sql
delete_after <= now()
and deleted_at is null
and preservation_hold = false
and (
  cleanup_claimed_at is null
  or cleanup_claimed_at < now() - interval '30 minutes'
)
```

For the selected batch, atomically set `cleanup_claimed_at = now()` and increment `cleanup_attempts`, then return `id, storage_path`. Limit each batch to exactly 100 rows and order oldest due first. Revoke execute from public/anon/authenticated and grant execute only to `service_role`.

`mark_business_verification_evidence_storage_deleted()` requires service role, sets `deleted_at = now()` and clears `cleanup_claimed_at` only after Storage deletion has succeeded. A failed Storage deletion leaves the claim in place; the row becomes retryable after 30 minutes.

- [ ] **Step 2: Implement idempotent Edge Function**

Pseudo-flow must be literal in code:

```ts
const due = await supabase.rpc('claim_due_business_verification_evidence', { p_limit: 100 })
for (const item of due.data ?? []) {
  const removed = await supabase.storage.from('business-verification').remove([item.storage_path])
  if (removed.error) continue
  await supabase.rpc('mark_business_verification_evidence_storage_deleted', {
    p_evidence_id: item.id,
  })
}
```

Use server environment variables supplied by Supabase runtime. The function must reject requests unless header `x-cleanup-secret` exactly matches server secret `CLEANUP_CRON_SECRET`; do not log either value. After that check, create the privileged Supabase client with `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`. Never expose either privileged secret to Vite/client.

- [ ] **Step 3: Write the Admin/release runbook**

Include:

- create dedicated Admin Auth account;
- manually set only that account's `public.users.role='admin'`;
- enroll TOTP and confirm AAL2;
- never use that Admin as Owner/Manager of real Businesses;
- generate one random `CLEANUP_CRON_SECRET`, store it both as an Edge Function secret and in Supabase Vault for the scheduler; never commit its value;
- deploy cleanup Edge Function with normal JWT verification enabled;
- configure a daily scheduled invocation that sends a valid project Authorization header plus `x-cleanup-secret` from Vault, without committing either value;
- verify one due test object is deleted and `deleted_at` recorded;
- verification review checklist and emergency `under_review` procedure.

- [ ] **Step 4: Deploy/test retention worker with one synthetic due file**

Create a test evidence object/metadata due in the past, run the function, and prove:

- object deleted;
- metadata retained;
- `deleted_at` set;
- check/submission/event rows preserved;
- preservation-hold evidence not deleted;
- second run is a no-op for already deleted row;
- two near-simultaneous claim calls do not return the same actively claimed row;
- a simulated failed deletion becomes claimable again after the stale-claim window.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/cleanup-business-verification-evidence/index.ts supabase/migrations/20260909110000_verification_evidence_retention.sql docs/runbooks/admin-verification-beta.md
git commit -m "feat: add verification evidence retention worker"
```

---

### Task 9: Admin Trust System Checkpoint

**Files:**
- No new files unless defects are found.

- [ ] **Step 1: Full automated verification**

Run:

```bash
npm test
npm run typecheck
npm run build
supabase db lint --linked
```

Expected: all PASS.

- [ ] **Step 2: End-to-end adversarial verification before cleanup**

Using test data, exercise:

1. Owner submits case;
2. dedicated Admin AAL2 reviews;
3. missing representation check blocks verify;
4. open `deposit_request`/critical flag blocks verify;
5. all four pass + no critical flag enables server verify;
6. verified Business can publish;
7. Worker sees verified badge, never private phone/evidence;
8. serious risk moves Business under review and hides it from new verified-only discovery;
9. existing bookings remain;
10. resolve/re-review or revoke behaves correctly.

- [ ] **Step 3: Confirm Admin conflict rule**

Temporarily use a test Admin that is a member of a test Business and prove `ADMIN_SELF_VERIFICATION_DENIED`. Roll back membership/role fixture after smoke.

- [ ] **Step 4: Stop for user manual checkpoint**

Do not run public-beta cleanup. Preserve all current test marketplace data until the user confirms Trust QA is complete and explicitly proceeds to the Beta QA + Cleanup plan.
