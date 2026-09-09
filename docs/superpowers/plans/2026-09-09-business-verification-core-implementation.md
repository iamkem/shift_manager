# ShiftHuế Business Verification Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a verified-phone Business Owner create an auditable manual-verification case, upload private evidence, submit immutable verification snapshots, and respond to `needs_info` without allowing any client to self-verify a Business.

**Architecture:** Verification is a separate subsystem from `businesses`. Postgres stores one case per Business, immutable submissions, evidence metadata, reviewer checks/flags, and append-only events; a private Supabase Storage bucket stores files. Business clients interact only through Owner-scoped RPCs plus narrowly-scoped private Storage access, while `businesses.is_verified` remains false until the later Admin plan authorizes it.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Supabase Postgres/RLS/RPC, Supabase Storage JS v2, Node test runner.

**Spec:** `docs/superpowers/specs/2026-09-09-public-beta-trust-verification-design.md`

## Global Constraints

- Business verification is manual; no score or automatic approval.
- Owner manages verification in beta; Manager may not submit/alter it.
- Hiring/representation authority is a hard gate and never inferred from phone OTP alone.
- Citizen ID/selfie is not requested by default.
- Submission snapshots and their evidence sets are immutable after submit.
- Evidence files are private, use opaque paths, and never place PII in object names.
- Supported beta evidence: PDF/JPG/PNG, maximum 10 MB per file.
- Normal clients cannot read raw verification tables.
- New submission deterministically resets all four reviewer checks to `pending`; the fifth safety gate is derived from critical flags.
- This plan does not implement Admin decisions or set `businesses.is_verified = true`.
- Do not push git unless explicitly requested by the user.

---

## File Structure

- Create `src/domain/businessVerification.ts` — statuses, form types, validation, status/copy helpers.
- Create `src/data/businessVerificationData.ts` — Owner RPC and private Storage adapter.
- Create `src/components/BusinessVerificationPanel.tsx` — dashboard status/CTA.
- Create `src/components/BusinessVerificationForm.tsx` — Owner submission/resubmission form.
- Create `src/components/BusinessVerificationEvidenceUploader.tsx` — controlled evidence upload list.
- Modify `src/components/BusinessDashboard.tsx` — render Owner verification panel.
- Modify `src/App.tsx` — load case/context, route `/business/verification`, submit and refresh.
- Modify `src/lib/supabase.ts` — type Storage methods used by evidence adapter.
- Modify `src/styles.css` — verification UI using existing tokens.
- Create `tests/business-verification.test.ts` — domain validation/state behavior.
- Create `tests/business-verification-data.test.ts` — RPC payload/row mapping contracts.
- Create migration `supabase/migrations/20260909104000_business_verification_core.sql` — tables, private bucket, RLS/grants, and immutable verification persistence.
- Create migration `supabase/migrations/20260909105000_business_verification_owner_rpc.sql` — Owner case/evidence/submission RPCs and deterministic check reset rules.

---

### Task 1: Business Verification Domain Contract

**Files:**
- Create: `src/domain/businessVerification.ts`
- Test: `tests/business-verification.test.ts`

**Interfaces:**
- Produces: `BusinessVerificationStatus`.
- Produces: `BusinessVerificationFormValues`.
- Produces: `VerificationEvidenceKind`.
- Produces: `validateBusinessVerificationForm(values): string | null`.
- Produces: `getBusinessVerificationStatusPresentation(status)`.
- Produces: `canOwnerSubmitVerification(status): boolean`.

Use these exact type shapes:

```ts
export type BusinessVerificationStatus =
  | 'draft'
  | 'pending'
  | 'needs_info'
  | 'verified'
  | 'under_review'
  | 'revoked'
  | 'rejected'

export type BusinessOrganizationType = 'company' | 'household_business' | 'other'
export type BusinessRepresentativeRelationship = 'owner' | 'legal_representative' | 'authorized_manager'
export type AuthorityProofMethod =
  | 'registered_owner'
  | 'official_contact_confirmation'
  | 'business_domain_email'
  | 'written_authorization'
  | 'other'

export type VerificationEvidenceKind =
  | 'business_registration'
  | 'hiring_authority'
  | 'location'
  | 'identity'
  | 'other'

export interface BusinessVerificationFormValues {
  legalName: string
  organizationType: BusinessOrganizationType
  registrationId: string
  operatingAddress: string
  googleMapsUrl: string
  websiteUrl: string
  facebookUrl: string
  representativeRelationship: BusinessRepresentativeRelationship
  authorityProofMethods: AuthorityProofMethod[]
  explanation: string
  evidenceIds: string[]
}
```

- [ ] **Step 1: Write failing domain tests**

Cover:

```ts
assert.equal(validateBusinessVerificationForm(validValues), null)
assert.equal(validateBusinessVerificationForm({ ...validValues, legalName: '' }), 'VERIFICATION_LEGAL_NAME_REQUIRED')
assert.equal(validateBusinessVerificationForm({ ...validValues, operatingAddress: '' }), 'VERIFICATION_ADDRESS_REQUIRED')
assert.equal(validateBusinessVerificationForm({ ...validValues, authorityProofMethods: [] }), 'VERIFICATION_AUTHORITY_PROOF_REQUIRED')
assert.equal(canOwnerSubmitVerification('draft'), true)
assert.equal(canOwnerSubmitVerification('needs_info'), true)
assert.equal(canOwnerSubmitVerification('rejected'), true)
assert.equal(canOwnerSubmitVerification('pending'), false)
assert.equal(canOwnerSubmitVerification('revoked'), false)
```

Also test that `identity` evidence presentation warns that identity documents are requested only when ShiftHuế explicitly asks for them.

- [ ] **Step 2: Run focused test**

Run: `node --test tests/business-verification.test.ts`

Expected: FAIL because the domain file does not exist.

- [ ] **Step 3: Implement the minimal pure contract**

Validation must require legal name, organization type, operating address, representative relationship, and at least one authority-proof method. `registrationId`, URLs, explanation, and evidence remain conditional/optional at domain level because small establishments may lack them.

Status copy must be concise Vietnamese:

- `draft` → `Chưa gửi`;
- `pending` → `Chờ kiểm tra`;
- `needs_info` → `Cần bổ sung`;
- `verified` → `Đã xác minh`;
- `under_review` → `Đang xem xét`;
- `revoked` → `Đã thu hồi`;
- `rejected` → `Chưa được xác minh`.

- [ ] **Step 4: Run tests**

Run: `node --test tests/business-verification.test.ts && npm test`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/businessVerification.ts tests/business-verification.test.ts
git commit -m "feat: add business verification domain contract"
```

---

### Task 2: Verification Persistence, Audit Model, and Private Bucket

**Files:**
- Create: `supabase/migrations/20260909104000_business_verification_core.sql`

**Interfaces:**
- Produces tables: `business_verification_cases`, `business_verification_submissions`, `business_verification_evidence`, `business_verification_submission_evidence`, `business_verification_checks`, `business_verification_flags`, `business_verification_events`.
- Produces private Storage bucket: `business-verification`.

- [ ] **Step 1: Create the schema in one forward migration**

Use text checks rather than new Postgres enums so future verification lifecycle additions do not require enum-rewrite ceremony.

Create the tables with these concrete columns and relationships:

```sql
create table public.business_verification_cases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','pending','needs_info','verified','under_review','revoked','rejected')),
  current_submission_id uuid,
  reviewed_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  verified_by uuid references public.users(id) on delete set null,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_verification_submissions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  legal_name text not null,
  organization_type text not null
    check (organization_type in ('company','household_business','other')),
  registration_id text,
  operating_address text not null,
  google_maps_url text,
  website_url text,
  facebook_url text,
  representative_relationship text not null
    check (representative_relationship in ('owner','legal_representative','authorized_manager')),
  authority_proof_methods text[] not null
    check (
      cardinality(authority_proof_methods) > 0
      and authority_proof_methods <@ array[
        'registered_owner',
        'official_contact_confirmation',
        'business_domain_email',
        'written_authorization',
        'other'
      ]::text[]
    ),
  explanation text,
  submitted_by uuid references public.users(id) on delete set null,
  submitted_at timestamptz not null default now()
);

alter table public.business_verification_cases
  add constraint business_verification_cases_current_submission_fkey
  foreign key (current_submission_id)
  references public.business_verification_submissions(id)
  on delete set null;

create table public.business_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  kind text not null
    check (kind in ('business_registration','hiring_authority','location','identity','other')),
  storage_path text not null unique,
  is_sensitive_identity boolean not null default false,
  uploaded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  delete_after timestamptz,
  preservation_hold boolean not null default false,
  deleted_at timestamptz
);

create table public.business_verification_submission_evidence (
  submission_id uuid not null references public.business_verification_submissions(id) on delete cascade,
  evidence_id uuid not null references public.business_verification_evidence(id) on delete cascade,
  primary key (submission_id, evidence_id)
);

create table public.business_verification_checks (
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  check_key text not null
    check (check_key in ('business_exists','contact_identity','representation_right','location_exists')),
  status text not null default 'pending'
    check (status in ('pending','pass','fail')),
  submission_id uuid references public.business_verification_submissions(id) on delete set null,
  checked_by uuid references public.users(id) on delete set null,
  checked_at timestamptz,
  evidence_note text,
  updated_at timestamptz not null default now(),
  primary key (case_id, check_key)
);

create table public.business_verification_flags (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  flag_type text not null
    check (flag_type in ('identity_mismatch','representation_unclear','location_mismatch','suspicious_document','deposit_request','brand_impersonation','duplicate_business_claim','other')),
  severity text not null check (severity in ('warning','critical')),
  status text not null default 'open' check (status in ('open','resolved')),
  note text not null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_by uuid references public.users(id) on delete set null,
  resolved_note text,
  resolved_at timestamptz
);

create table public.business_verification_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.business_verification_cases(id) on delete cascade,
  actor_id uuid references public.users(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
```

Add indexes on `(status, updated_at desc)` for cases, `(case_id, submitted_at desc)` for submissions, `(case_id, created_at)` for events, `(case_id, status, severity)` for flags, and `(delete_after)` for evidence rows where `deleted_at is null and preservation_hold = false`.

- [ ] **Step 2: Make audit/submission records immutable to normal clients**

Enable RLS on every verification table and:

```sql
revoke all on table ... from public, anon, authenticated;
```

No direct table mutation grants are given to Owner or Admin UI. All product reads/writes go through security-definer RPCs implemented in this and the Admin plan.

- [ ] **Step 3: Create the private Storage bucket**

Insert bucket config only if missing:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-verification',
  'business-verification',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
```

Because verification tables themselves have no authenticated SELECT grants, expose one narrow security-definer boolean helper for Storage RLS:

```sql
public.can_owner_access_verification_storage_object(
  p_storage_path text,
  p_require_unsubmitted boolean
) returns boolean
```

It returns true only when the evidence row with that exact `storage_path` belongs to a case whose Business has `member_role='owner'` for `auth.uid()`, `uploaded_by=auth.uid()`, and `deleted_at is null`. When `p_require_unsubmitted=true`, it additionally requires that no `business_verification_submission_evidence` row references the evidence. Grant execute to `authenticated`, but return only a boolean and expose no evidence data.

Then add Storage object policies narrower than a Business-prefix check:

- `INSERT`: `bucket_id='business-verification'` and helper `(name, false)` is true, so the path must already have been prepared server-side;
- `SELECT`: same bucket/helper `(name, false)` condition;
- `DELETE`: same bucket plus helper `(name, true)`, so submitted evidence cannot be deleted by Owner.

This prevents Owners from uploading arbitrary unregistered objects under a Business prefix or deleting evidence already frozen into an immutable submission. Admin Storage access is added later with strong Admin authorization; do not grant Manager access here.

- [ ] **Step 4: Verify migration syntax/lint after apply**

Run:

```bash
supabase db push --linked
supabase db lint --linked
```

Expected: no schema/function errors.

- [ ] **Step 5: Remote permission smoke**

Confirm authenticated non-owner, Manager, Worker, and anon cannot directly select/update verification tables or list another Business's evidence objects. Use a test Owner to confirm the intended bucket prefix is uploadable only for their Business.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260909104000_business_verification_core.sql
git commit -m "feat: add business verification persistence"
```

---

### Task 3: Owner Verification RPC Contract

**Files:**
- Create: `supabase/migrations/20260909105000_business_verification_owner_rpc.sql`.

**Interfaces:**
- Produces: `public.get_or_create_business_verification_case(p_business_id uuid) returns uuid`.
- Produces: `public.get_business_verification_context(p_business_id uuid)`.
- Produces: `public.prepare_business_verification_evidence(p_business_id uuid, p_kind text, p_extension text) returns table (evidence_id uuid, storage_path text)`.
- Produces: `public.mark_business_verification_evidence_deleted(p_evidence_id uuid) returns void`.
- Produces: `public.submit_business_verification(p_business_id uuid, p_legal_name text, p_organization_type text, p_registration_id text, p_operating_address text, p_google_maps_url text, p_website_url text, p_facebook_url text, p_representative_relationship text, p_authority_proof_methods text[], p_explanation text, p_evidence_ids uuid[]) returns uuid` returning submission id.

- [ ] **Step 1: Implement a shared Owner assertion inside each RPC**

Every Owner mutation requires:

```sql
exists (
  select 1 from public.business_members bm
  where bm.business_id = p_business_id
    and bm.user_id = auth.uid()
    and bm.member_role = 'owner'
)
```

and `perform public.require_verified_phone();` from the Phone Trust plan.

Manager receives `BUSINESS_OWNER_REQUIRED`.

- [ ] **Step 2: Implement case creation/read**

`get_or_create_business_verification_case()` creates exactly one `draft` case per Business with four `pending` check rows and appends `case_created` only on first creation.

`get_business_verification_context()` returns only the current Owner's Business and includes:

- case id/status/current submission id;
- latest Admin `decision_note`/request-for-info note suitable for Owner display;
- Business display name/address/contact name/contact phone;
- current account email;
- masked account phone and whether `phone_confirmed_at` exists;
- latest immutable submission fields if one exists;
- active Owner-visible evidence metadata for the case (`id`, `kind`, `storage_path`, `created_at`, `deleted_at`) without Admin review notes.

Do not return Admin-only evidence notes/check notes/flags.

- [ ] **Step 3: Implement server-generated opaque evidence paths**

`prepare_business_verification_evidence()` is allowed only while the case is `draft`, `needs_info`, or `rejected`, and accepts only:

```text
kind: business_registration | hiring_authority | location | identity | other
extension: pdf | jpg | png
```

`kind='identity'` is accepted only when the case is `needs_info`, so the initial verification form cannot casually collect citizen-ID/selfie evidence before ShiftHuế explicitly requests more information.

Server creates `gen_random_uuid()` for evidence id and file stem, with path:

```text
<business_id>/<case_id>/<random_uuid>.<extension>
```

Set `is_sensitive_identity = (kind = 'identity')` and set `delete_after = now() + interval '7 days'` as an abandoned-upload safety deadline. Do not allow client to choose `storage_path`, sensitivity, or retention deadline.

- [ ] **Step 4: Implement immutable submit transaction**

`submit_business_verification()` receives the normalized form fields and `p_evidence_ids uuid[]`.

Server rules:

1. authenticated + verified phone + Owner;
2. case status must be `draft`, `needs_info`, or `rejected`;
3. validate required form values and authority proof methods;
4. every evidence id belongs to the case, is not deleted, and has a matching object in `storage.objects` bucket `business-verification`;
5. insert immutable submission;
6. insert `business_verification_submission_evidence` links;
7. set `delete_after = null` for evidence linked into the new immutable submission so active review does not race the abandoned-upload retention deadline;
8. set `current_submission_id` to the new submission;
9. reset exactly four checks to `pending`, `checked_by = null`, `checked_at = null`, `evidence_note = null`, and bind them to the new submission id;
10. set case status `pending`, clear stale decision/request note, update timestamp;
11. append `submission_created` event containing no full sensitive document numbers;
12. return submission id.

`revoked`, `pending`, `verified`, and `under_review` reject direct Owner submit with stable state error.

- [ ] **Step 5: Implement evidence deletion marker safely**

Owner may mark evidence deleted only when it is not linked to any immutable submission. The client must delete the Storage object first; then this RPC verifies the row is unlinked and marks `deleted_at = now()`.

- [ ] **Step 6: Remote transaction smoke tests**

Prove:

- Manager cannot create/submit case;
- unverified-phone Owner cannot submit;
- Owner gets one case only;
- submission is immutable;
- submission cannot attach evidence from another case;
- submit resets all four checks deterministically;
- revoked case cannot self-reapply;
- normal client cannot set `businesses.is_verified` through these RPCs.

Use rollback around writes where practical.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260909105000_business_verification_owner_rpc.sql
git commit -m "feat: add owner business verification rpc flow"
```

---

### Task 4: Verification Data and Storage Adapter

**Files:**
- Modify: `src/lib/supabase.ts`
- Create: `src/data/businessVerificationData.ts`
- Test: `tests/business-verification-data.test.ts`

**Interfaces:**
- Consumes Owner RPCs from Task 3.
- Produces: `fetchBusinessVerificationContext(businessId)`.
- Produces: `ensureBusinessVerificationCase(businessId)`.
- Produces: `uploadBusinessVerificationEvidence({ businessId, kind, file })`.
- Produces: `removeUnsubmittedBusinessVerificationEvidence(evidence)`.
- Produces: `submitBusinessVerification(businessId, values)`.

- [ ] **Step 1: Write failing row-mapping/payload tests**

Assert client payloads use server-owned field names only and cannot send:

- verification status;
- `verified_by`;
- check results;
- arbitrary Storage path;
- `is_sensitive_identity`.

Example:

```ts
assert.deepEqual(buildPrepareEvidenceRpcArgs('b1', 'hiring_authority', 'pdf'), {
  p_business_id: 'b1',
  p_kind: 'hiring_authority',
  p_extension: 'pdf',
})
```

- [ ] **Step 2: Run focused test**

Run: `node --test tests/business-verification-data.test.ts`

Expected: FAIL because adapter does not exist.

- [ ] **Step 3: Type the minimal Storage client surface**

Extend `SupabaseClientLike` with the exact methods used:

```ts
storage: {
  from: (bucket: string) => {
    upload: (path: string, file: File, options?: { contentType?: string; upsert?: boolean }) => Promise<{ data: unknown; error: SupabaseErrorLike | null }>
    remove: (paths: string[]) => Promise<{ data: unknown; error: SupabaseErrorLike | null }>
    createSignedUrl: (path: string, expiresIn: number) => Promise<{ data: { signedUrl?: string } | null; error: SupabaseErrorLike | null }>
  }
}
```

- [ ] **Step 4: Implement upload flow**

`uploadBusinessVerificationEvidence()`:

1. validate `file.size <= 10 * 1024 * 1024` and map MIME type exactly: `application/pdf → pdf`, `image/jpeg → jpg`, `image/png → png`; reject every other MIME type before RPC;
2. call `prepare_business_verification_evidence` with the canonical extension derived from MIME, never from the user-supplied filename;
3. upload to returned opaque path with the original MIME as `contentType` and `upsert: false`;
4. on upload failure, surface an error and do not attach the evidence to any submission;
5. return `{ id, kind, storagePath, fileNameForDisplay }`, where the original local file name is not persisted as Storage path.

- [ ] **Step 5: Implement removal and submit adapters**

For unsubmitted evidence deletion:

1. Storage `remove([path])`;
2. only after successful Storage removal, call `mark_business_verification_evidence_deleted`.

For submit, trim text fields and send only domain values + evidence IDs.

- [ ] **Step 6: Run tests/build**

Run: `node --test tests/business-verification-data.test.ts && npm test && npm run typecheck && npm run build`

Expected: all PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/supabase.ts src/data/businessVerificationData.ts tests/business-verification-data.test.ts
git commit -m "feat: add business verification data client"
```

---

### Task 5: Owner Verification UI

**Files:**
- Create: `src/components/BusinessVerificationPanel.tsx`
- Create: `src/components/BusinessVerificationForm.tsx`
- Create: `src/components/BusinessVerificationEvidenceUploader.tsx`
- Modify: `src/styles.css`
- Test: `tests/business-verification.test.ts`

**Interfaces:**
- Consumes domain types/status presentation and data functions.
- `BusinessVerificationPanel` receives current status, Owner boolean, decision/request note, and `onOpenVerification`.
- `BusinessVerificationForm` receives context/default values/evidence and `onSubmit`/upload/remove callbacks.

- [ ] **Step 1: Add failing pure presentation tests**

Test CTA rules:

```ts
getBusinessVerificationPrimaryAction('draft') === 'Yêu cầu xác minh'
getBusinessVerificationPrimaryAction('needs_info') === 'Bổ sung thông tin'
getBusinessVerificationPrimaryAction('rejected') === 'Gửi lại yêu cầu'
getBusinessVerificationPrimaryAction('pending') === null
getBusinessVerificationPrimaryAction('verified') === null
```

- [ ] **Step 2: Run focused domain test**

Run: `node --test tests/business-verification.test.ts`

Expected: FAIL until helper is implemented.

- [ ] **Step 3: Implement compact dashboard panel**

For Owner only, show:

- current status;
- concise explanation;
- Admin `needs_info` note when present;
- CTA only when the state permits Owner action.

Manager sees verification status/badge via existing Business heading but no verification-management CTA.

- [ ] **Step 4: Implement form sections exactly from spec**

A. workplace/legal information;
B. representative information with masked verified phone state;
C. hiring-authority methods;
D. location evidence.

Do not show trust score. Do not ask for citizen ID by default. `identity` evidence option appears only in a clearly-labelled supplemental-evidence area when ShiftHuế/Admin has asked for it.

- [ ] **Step 5: Implement evidence uploader UX**

- accept PDF/JPG/PNG only;
- reject >10 MB before upload;
- show upload in progress;
- allow removal only before submit;
- never render a public Storage URL;
- show private preview only from a short-lived signed URL when requested.

- [ ] **Step 6: Run tests/typecheck/build and manual responsive check**

Run: `npm test && npm run typecheck && npm run build`.

Then manually verify the form at mobile and desktop widths, including `needs_info` copy and upload errors.

- [ ] **Step 7: Commit**

```bash
git add src/components/BusinessVerificationPanel.tsx src/components/BusinessVerificationForm.tsx src/components/BusinessVerificationEvidenceUploader.tsx src/domain/businessVerification.ts src/styles.css tests/business-verification.test.ts
git commit -m "feat: add owner business verification ui"
```

---

### Task 6: Wire Verification Into Business Area

**Files:**
- Modify: `src/components/BusinessDashboard.tsx`
- Modify: `src/App.tsx`
- Modify: `src/data/businessVerificationData.ts`
- Test: `tests/business-verification-data.test.ts`

**Interfaces:**
- Adds route: `/business/verification` for the currently selected Owner Business.
- Selected Business switch refreshes verification context.

- [ ] **Step 1: Add a failing data-contract test for context fallback**

If the RPC returns no case yet, mapping must produce a deterministic Owner UI state with `status: 'draft'` only after `ensureBusinessVerificationCase()` has returned a case id; do not invent a fake case id client-side.

- [ ] **Step 2: Run focused test**

Run: `node --test tests/business-verification-data.test.ts`

Expected: FAIL until mapping is added.

- [ ] **Step 3: Add App state/refresh boundary**

Keep verification state separate from shifts/team state:

- `businessVerificationContext`;
- loading/error;
- evidence upload/submission mutation states.

Refresh when selected Business changes and the current membership is Owner.

- [ ] **Step 4: Route CTA and submit lifecycle**

- Owner dashboard CTA navigates `/business/verification`;
- route denies Manager/unrelated user and returns to `/business` with safe copy;
- successful submit refreshes context and returns to dashboard with `Chờ kiểm tra`;
- `needs_info` re-submit creates a new immutable submission rather than editing the previous one.

- [ ] **Step 5: Regression verification**

Run: `npm test && npm run typecheck && npm run build`.

Manual flows:

- Owner creates case and submits;
- Manager cannot open Owner verification UI;
- pending case cannot be edited;
- `needs_info` can submit a new version;
- unverified Business still cannot publish a shift;
- Worker capability of the same account is unchanged.

- [ ] **Step 6: Commit**

```bash
git add src/App.tsx src/components/BusinessDashboard.tsx src/data/businessVerificationData.ts tests/business-verification-data.test.ts
git commit -m "feat: wire business verification submission flow"
```

---

### Task 7: Business Verification Core Checkpoint

**Files:**
- No new files unless a defect is found.

- [ ] **Step 1: Full automated verification**

Run:

```bash
npm test
npm run typecheck
npm run build
supabase db lint --linked
```

Expected: all PASS.

- [ ] **Step 2: Remote authorization/evidence smoke**

Prove with existing test accounts:

- Owner can create/submit case;
- Manager cannot;
- unrelated Worker cannot read case/evidence;
- evidence is not publicly listable/readable;
- new submission resets reviewer checks;
- `businesses.is_verified` remains false after Owner submit.

- [ ] **Step 3: Inspect git/status and stop for user manual checkpoint**

Run `git status --short` and `git log -7 --oneline`.

Do not start Admin Verification until the user confirms the Owner-side flow is acceptable or explicitly asks to continue.
