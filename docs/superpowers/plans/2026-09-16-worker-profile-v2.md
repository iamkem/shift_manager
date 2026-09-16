# Worker Profile & Progressive Verification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add private Worker identity/media and Business-only Worker profile viewing, then simplify the Business-facing Workplace verification flow without weakening existing Admin verification hard gates.

**Architecture:** Extend `worker_profiles` additively with avatar/bio/school visibility and keep Worker media in a dedicated private Storage bucket. Worker self-editing lives under Account; Business viewing is a narrow authenticated RPC scoped to a managed Workplace and returns richer reliability/history only when a legitimate booking/work relationship exists. Verification UX is simplified by prefilling Workplace profile/account data and collecting only relationship/authority up front; existing Admin checks, evidence privacy, AAL2, flags and retention remain authoritative.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, Supabase Postgres/RPC/RLS/Storage, Node test runner, existing Account/Business/verification/navigation foundations.

**Spec:** `docs/superpowers/specs/2026-09-16-workplace-worker-identity-v2-design.md`

## Global Constraints

- Worker Profile is not anonymous/public and must not get an indexable public route.
- Worker avatar lives in private `worker-media`, never `marketplace-media`.
- Business profile RPCs never return Worker email, phone, auth metadata, identity evidence or unrelated Business booking history.
- Any current Owner/Manager may view approved basic Worker identity within a Business route context.
- Reliability/history is returned only when the Worker has legitimate booking/work history with the caller's managed Workplace.
- Worker controls whether school is visible to Business viewers.
- No opaque reliability score, star rating or public review text.
- Existing roster lifecycle actions, review/report behavior, phone verification boolean and no-show/late-cancel semantics remain intact.
- Business verification remains optional for publishing after Plan B; simplifying verification must never reintroduce a publish gate.
- Preserve Admin checks: `business_exists`, `contact_identity`, `representation_right`, `location_exists`.
- Preserve Admin AAL2, self-verification denial, flags, private evidence and retention behavior.
- Evidence is optional on initial verification submission; show/upload it when Business chooses or when ShiftHuế requests more information.
- Never rerun public-beta cleanup.

---

## File Map

**Database / storage**
- Create: `supabase/migrations/20260916120000_worker_profile_v2.sql` — Worker profile fields, private media bucket/policies, self/profile Business RPCs.
- Create: `supabase/migrations/20260916121000_progressive_verification_context.sql` — enrich verification context from Workplace profile without changing Admin hard gates.
- Test: `tests/worker-profile-v2-migration.test.ts`
- Test: `tests/progressive-verification.test.ts`

**Domain / data**
- Create: `src/domain/workerProfile.ts`
- Create: `src/data/workerProfileData.ts`
- Modify: `src/data/businessData.ts`
- Modify: `src/data/businessVerificationData.ts`
- Modify: `src/domain/businessVerification.ts`

**Navigation / UI**
- Modify: `src/domain/navigation.ts`
- Create: `src/components/WorkerAvatar.tsx`
- Create: `src/components/WorkerProfileEditor.tsx`
- Create: `src/components/BusinessWorkerProfile.tsx`
- Modify: `src/components/BusinessRoster.tsx`
- Modify: `src/components/AccountHub.tsx`
- Modify: `src/components/BusinessVerificationForm.tsx`
- Modify: `src/components/BusinessVerificationPanel.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

**Regression**
- Create: `tests/worker-profile-v2.test.ts`
- Create: `tests/business-verification-form-v2.test.ts`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/account-mvp-ui.test.ts`
- Modify: `tests/e3-business-polish.test.ts`
- Modify: `tests/business-verification-owner-rpc.test.ts`
- Modify: `tests/admin-verification-mutations.test.ts`
- Modify: `tests/e4-admin-polish.test.ts`

---

### Task C1: Add Private Worker Profile Schema and Storage Contracts

**Files:**
- Create: `tests/worker-profile-v2-migration.test.ts`
- Create: `supabase/migrations/20260916120000_worker_profile_v2.sql`

**Interfaces:**
- Adds `worker_profiles.avatar_path`, `bio`, `show_school`.
- Creates private bucket `worker-media`.
- Produces RPC `get_my_worker_profile()`.
- Produces RPC `save_my_worker_profile(p_bio text,p_school text,p_show_school boolean,p_skills public.job_type[])`.
- Produces RPCs `prepare_worker_avatar_upload() returns text`, `finalize_worker_avatar_upload(text) returns text`, `clear_worker_avatar() returns text`.

- [ ] **Step 1: Write failing migration tests**

```ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916120000_worker_profile_v2.sql', import.meta.url),
  'utf8',
)

test('worker profile V2 is additive and defaults school visibility off', () => {
  assert.match(migration, /add column if not exists avatar_path text/)
  assert.match(migration, /add column if not exists bio text/)
  assert.match(migration, /add column if not exists show_school boolean not null default false/)
})

test('worker media bucket is private and raster-only', () => {
  assert.match(migration, /'worker-media'/)
  assert.match(migration, /false,/)
  assert.match(migration, /array\['image\/jpeg','image\/png','image\/webp'\]/)
})

test('normal clients never receive raw worker profile table grants', () => {
  assert.match(migration, /revoke all on table public\.worker_profiles from public, anon, authenticated/)
  assert.match(migration, /get_my_worker_profile/)
})
```

- [ ] **Step 2: Run focused test and confirm RED**

```bash
node --test tests/worker-profile-v2-migration.test.ts
```

Expected: FAIL because migration does not exist.

- [ ] **Step 3: Add nullable/self-editable fields**

```sql
alter table public.worker_profiles
  add column if not exists avatar_path text,
  add column if not exists bio text,
  add column if not exists show_school boolean not null default false;
```

Do not reset existing school/skills/completed/reliability values.

- [ ] **Step 4: Create the private bucket**

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'worker-media',
  'worker-media',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
```

Worker upload paths are server-generated:

`workers/<auth.uid()>/avatar/<uuid>.webp`

`prepare_worker_avatar_upload()` returns only that path. Storage INSERT/DELETE policy must parse the Worker ID segment and require it equals `auth.uid()`.

`finalize_worker_avatar_upload(p_storage_path)` verifies canonical own prefix and object existence before updating only current user's `worker_profiles.avatar_path`; returns previous path for cleanup.

`clear_worker_avatar()` sets own path null and returns old path.

- [ ] **Step 5: Replace raw self-table editing with narrow self RPCs**

Existing app currently has legacy grants/policies for self `school, skills`. Keep compatibility during rollout but make V2 frontend use RPCs.

`get_my_worker_profile()` returns:

```text
worker_id uuid
display_name text
avatar_path text
bio text
school text
show_school boolean
skills public.job_type[]
completed_shifts integer
punctuality_rate numeric
```

Only `auth.uid()` row.

`save_my_worker_profile` updates only `bio`, `school`, `show_school`, `skills`, normalizes blank bio/school to null and never accepts display name, reliability or avatar path from caller.

- [ ] **Step 6: Run focused migration tests**

```bash
node --test tests/worker-profile-v2-migration.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add tests/worker-profile-v2-migration.test.ts supabase/migrations/20260916120000_worker_profile_v2.sql
git -c commit.gpgsign=false commit -m "feat: add private worker profile foundation"
```

---

### Task C2: Business-Authorized Worker Profile RPC with Relationship-Gated Signals

**Files:**
- Modify: `supabase/migrations/20260916120000_worker_profile_v2.sql`
- Modify: `tests/worker-profile-v2-migration.test.ts`

**Interfaces:**
- Produces `get_worker_profile_for_business(p_business_id uuid,p_worker_id uuid) returns jsonb`.
- Produces authorized Worker avatar Storage SELECT helper/policy.

- [ ] **Step 1: Write failing privacy tests**

```ts
test('business worker profile validates operator membership and never selects auth contacts', () => {
  const section = sliceFunction(migration, 'get_worker_profile_for_business')
  assert.match(section, /member_role in \('owner','manager'\)/)
  assert.match(section, /has_relationship/)
  assert.doesNotMatch(section, /auth\.users|email|phone/)
})

test('relationship history is scoped to requested managed workplace', () => {
  const section = sliceFunction(migration, 'get_worker_profile_for_business')
  assert.match(section, /s\.business_id = p_business_id/)
  assert.doesNotMatch(section, /jsonb_agg\([^)]*business_id/)
})
```

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/worker-profile-v2-migration.test.ts
```

- [ ] **Step 3: Implement the RPC**

First validate caller:

```sql
if auth.uid() is null then
  raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
end if;

if not exists (
  select 1 from public.business_members bm
  where bm.business_id = p_business_id
    and bm.user_id = auth.uid()
    and bm.member_role in ('owner','manager')
) then
  raise exception using errcode = 'P0001', message = 'BUSINESS_ACCESS_DENIED';
end if;
```

Compute `v_has_relationship` only from bookings whose Shift belongs to `p_business_id`:

```sql
select exists (
  select 1
  from public.shift_bookings sb
  join public.shifts s on s.id = sb.shift_id
  where sb.worker_id = p_worker_id
    and s.business_id = p_business_id
) into v_has_relationship;
```

Always-approved basic return fields:

- Worker ID;
- display name;
- avatar path;
- bio;
- skills;
- school only when `show_school=true`.

Only if `v_has_relationship=true`, return:

- completed shift count;
- current punctuality value or approved concrete derived presentation inputs;
- recent late cancellation count (90 days);
- recent no-show count (90 days);
- up to 10 booking history entries **only for `p_business_id`**, with shift title/start/status.

Otherwise those richer fields are JSON null/empty array.

Never join `auth.users`, verification evidence, reports by other Businesses or bookings from unrelated Business IDs.

- [ ] **Step 4: Add private avatar read policy**

Create helper `can_business_read_worker_media(p_worker_id uuid)` that returns true only when caller is authenticated and currently has Owner/Manager membership in at least one Workplace. This matches the approved basic-profile privacy boundary; it does not expose a Worker directory because caller still needs a Worker ID/path returned by an authorized app RPC.

Storage SELECT policy for `worker-media` allows:

- the Worker themself; or
- `can_business_read_worker_media(worker_id parsed from canonical path)`.

No anonymous SELECT policy.

- [ ] **Step 5: Run tests**

```bash
node --test tests/worker-profile-v2-migration.test.ts
git diff --check
```

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260916120000_worker_profile_v2.sql tests/worker-profile-v2-migration.test.ts
git -c commit.gpgsign=false commit -m "feat: add business worker profile privacy contract"
```

---

### Task C3: Worker Profile Domain/Data and Private Avatar URLs

**Files:**
- Create: `src/domain/workerProfile.ts`
- Create: `src/data/workerProfileData.ts`
- Create: `tests/worker-profile-v2.test.ts`

**Interfaces:**
- Produces `MyWorkerProfile`, `BusinessWorkerProfile`, `WorkerRelationshipHistoryItem`.
- Produces `fetchMyWorkerProfile`, `saveMyWorkerProfile`, `uploadWorkerAvatar`, `clearWorkerAvatar`, `fetchWorkerProfileForBusiness`, `createWorkerAvatarSignedUrl`.

- [ ] **Step 1: Write failing mapper/privacy tests**

```ts
const basic = mapBusinessWorkerProfile({
  worker_id: 'w1', display_name: 'Minh', avatar_path: null, bio: 'Đã từng phục vụ quán cà phê',
  school: null, skills: ['service'], has_relationship: false,
  completed_shifts: null, recent_late_cancellations: null, recent_no_shows: null, workplace_history: [],
})
assert.equal(basic.hasRelationship, false)
assert.equal(basic.completedShifts, undefined)
assert.deepEqual(basic.workplaceHistory, [])
```

Also source-test that no row/type includes email/phone fields.

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/worker-profile-v2.test.ts
```

- [ ] **Step 3: Implement domain models and concrete reliability copy helper**

`src/domain/workerProfile.ts`:

```ts
export interface MyWorkerProfile {
  id: string
  displayName: string
  avatarPath?: string
  bio?: string
  school?: string
  showSchool: boolean
  skills: JobType[]
  completedShifts: number
  punctualityRate?: number
}

export interface BusinessWorkerProfile {
  id: string
  displayName: string
  avatarPath?: string
  bio?: string
  school?: string
  skills: JobType[]
  hasRelationship: boolean
  completedShifts?: number
  recentLateCancellations?: number
  recentNoShows?: number
  workplaceHistory: WorkerRelationshipHistoryItem[]
}

export function getWorkerReliabilityCopy(profile: BusinessWorkerProfile) {
  if (!profile.hasRelationship) return null
  if ((profile.recentNoShows ?? 0) === 0 && (profile.recentLateCancellations ?? 0) === 0) {
    return 'Không có vắng mặt hoặc huỷ sát giờ gần đây'
  }
  if ((profile.recentNoShows ?? 0) > 0) return `${profile.recentNoShows} lần vắng mặt trong 90 ngày gần đây`
  return `${profile.recentLateCancellations} lần huỷ sát giờ trong 90 ngày gần đây`
}
```

Do not convert these into scores/grades.

- [ ] **Step 4: Implement data adapters**

Self profile uses self RPCs. Avatar upload sequence:

1. `prepare_worker_avatar_upload`;
2. `prepareMarketplaceImage(rawFile, 1200)`;
3. upload to private `worker-media`;
4. `finalize_worker_avatar_upload`;
5. remove previous object if returned.

Signed read URL:

```ts
export async function createWorkerAvatarSignedUrl(storagePath: string) {
  const { data, error } = await getSupabaseClient().storage
    .from('worker-media')
    .createSignedUrl(storagePath, 15 * 60)
  if (error) throw new Error(error.message)
  return data.signedUrl
}
```

Do not persist signed URLs in DB/localStorage.

- [ ] **Step 5: Run focused + typecheck**

```bash
node --test tests/worker-profile-v2.test.ts
yarn typecheck
```

- [ ] **Step 6: Commit**

```bash
git add src/domain/workerProfile.ts src/data/workerProfileData.ts tests/worker-profile-v2.test.ts
git -c commit.gpgsign=false commit -m "feat: add worker profile data layer"
```

---

### Task C4: Worker Self-Profile Route and Account Entry

**Files:**
- Modify: `src/domain/navigation.ts`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Create: `src/components/WorkerAvatar.tsx`
- Create: `src/components/WorkerProfileEditor.tsx`
- Modify: `src/components/AccountHub.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/account-mvp-ui.test.ts`
- Modify: `tests/worker-profile-v2.test.ts`

**Interfaces:**
- Adds protected route `/account/profile` → `{ kind:'account_worker_profile' }`.
- Adds `buildAccountWorkerProfileUrl()`.
- Account hub adds `Hồ sơ người làm` entry without creating a new top-level navigation tab.

- [ ] **Step 1: Add failing route/UI tests**

```ts
assert.deepEqual(parseAppRoute('/account/profile', ''), { kind: 'account_worker_profile' })
assert.equal(buildAccountWorkerProfileUrl(), '/account/profile')
```

Require Account source to include `Hồ sơ người làm` and editor source to include `Ảnh đại diện`, `Giới thiệu ngắn`, `Kỹ năng`, and `Hiển thị trường học cho nơi làm việc`.

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/account-mvp-ui.test.ts tests/worker-profile-v2.test.ts
```

- [ ] **Step 3: Add protected route/back behavior**

Parser checks `/account/profile` before generic account handling. Back fallback returns `/account`. Active topbar section remains `account`.

Anonymous access follows the same Account auth gate as `/account`.

- [ ] **Step 4: Implement `WorkerAvatar`**

Reusable private avatar component accepts a signed URL already resolved by parent. Fallback uses display-name initial; no direct public Storage URL construction.

- [ ] **Step 5: Implement `WorkerProfileEditor`**

Fields:

- avatar optional;
- display name read-only in this slice (avoid mixing Account identity editing);
- `Giới thiệu ngắn` max 300 chars client + server-safe trim;
- skills existing job types;
- school optional;
- checkbox `Hiển thị trường học cho nơi làm việc`.

No reliability fields are editable.

Save profile separately from avatar upload so media failure does not lose text changes. Show concise retry error.

- [ ] **Step 6: Wire Account entry/App state**

Load profile only on Account profile route. Refresh Account/activity state only where needed. Clear signed avatar URLs on session change by discarding component state; do not cache cross-account.

- [ ] **Step 7: Run focused/full tests**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/account-mvp-ui.test.ts tests/worker-profile-v2.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 8: Commit**

```bash
git add src/domain/navigation.ts src/components/WorkerAvatar.tsx src/components/WorkerProfileEditor.tsx src/components/AccountHub.tsx src/App.tsx src/styles.css tests/navigation.test.ts tests/navigation-integration.test.ts tests/account-mvp-ui.test.ts tests/worker-profile-v2.test.ts
git -c commit.gpgsign=false commit -m "feat: add worker profile editing"
```

---

### Task C5: Business Worker Profile Route and Roster Identity Cards

**Files:**
- Modify: `src/domain/navigation.ts`
- Modify: `src/data/businessData.ts`
- Create: `src/components/BusinessWorkerProfile.tsx`
- Modify: `src/components/BusinessRoster.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/e3-business-polish.test.ts`
- Modify: `tests/worker-profile-v2.test.ts`

**Interfaces:**
- Adds route `/business/:businessId/workers/:workerId` with parent `tab` query preserved.
- Adds builder `buildBusinessWorkerProfileUrl(businessId,workerId,tab)`.
- Roster row adds avatar path and `Xem hồ sơ`.

- [ ] **Step 1: Add failing route/UI tests**

```ts
assert.deepEqual(parseAppRoute('/business/b1/workers/w1', '?tab=past'), {
  kind: 'business_worker_profile', businessId: 'b1', workerId: 'w1', tab: 'past',
})
```

Require Business profile source to avoid phone/email and include `Ca tại nơi làm việc của bạn` only when `hasRelationship`.

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/e3-business-polish.test.ts tests/worker-profile-v2.test.ts
```

- [ ] **Step 3: Extend roster read with avatar only**

Update `get_business_shift_roster` in the Worker V2 migration return shape to include `worker_avatar_path`. This roster is already authorized by Shift Workplace membership and already returns relationship-backed reliability; do not add bio/unrelated history here.

Map `avatarPath` into `BusinessRosterWorker`.

- [ ] **Step 4: Implement Business route**

Route must be nested under a concrete `businessId`. `App` validates current operator membership before fetching `get_worker_profile_for_business(businessId,workerId)`.

Back fallback returns the Business dashboard/roster parent context using current `tab`; if opened from a Shift roster, App history `backOr()` should preserve the actual previous Shift route when available.

- [ ] **Step 5: Implement `BusinessWorkerProfile`**

Always show:

- private signed avatar or fallback;
- display name;
- optional bio;
- skills;
- school only if server returned it.

Only when relationship true show:

- completed-shift signal;
- concrete reliability copy;
- `Ca tại nơi làm việc của bạn` history from this Workplace only.

Do not show phone, email, unrelated bookings, hidden school or review text from other Businesses.

- [ ] **Step 6: Upgrade roster**

Roster identity row uses avatar + name + existing completed/reliability signals and `Xem hồ sơ`. Lifecycle actions remain higher priority and behaviorally unchanged.

- [ ] **Step 7: Run full regression**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/e3-business-polish.test.ts tests/worker-profile-v2.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 8: Commit**

```bash
git add src/domain/navigation.ts src/data/businessData.ts src/components/BusinessWorkerProfile.tsx src/components/BusinessRoster.tsx src/App.tsx src/styles.css tests/navigation.test.ts tests/navigation-integration.test.ts tests/e3-business-polish.test.ts tests/worker-profile-v2.test.ts
git -c commit.gpgsign=false commit -m "feat: add business worker profile viewing"
```

---

### Task C6: Progressive Verification Context Prefilled from Workplace Profile

**Files:**
- Create: `tests/progressive-verification.test.ts`
- Create: `supabase/migrations/20260916121000_progressive_verification_context.sql`
- Modify: `src/data/businessVerificationData.ts`
- Modify: `src/domain/businessVerification.ts`
- Modify: `tests/business-verification-owner-rpc.test.ts`

**Interfaces:**
- Replaces `get_business_verification_context` return JSON only; mutation/admin hard gates remain unchanged.
- Adds Workplace profile fields into owner context: category/description/lat/lng/facebook/website/marketplace status.
- Business-facing initial values auto-use Workplace data without requiring duplicate entry.

- [ ] **Step 1: Write failing regression tests**

Migration/source tests must prove:

- owner-only access remains;
- account phone remains masked;
- new profile fields are included;
- evidence remains private and scoped to owner context;
- Admin verify still requires all four checks in existing mutation migration/tests;
- no change removes `require_verification_admin_aal2`.

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/progressive-verification.test.ts tests/business-verification-owner-rpc.test.ts tests/admin-verification-mutations.test.ts
```

- [ ] **Step 3: Replace only owner-context read function**

Start from the exact current `get_business_verification_context` semantics and add to returned JSON:

```text
business_category
business_description
business_latitude
business_longitude
business_facebook_url
business_website_url
business_marketplace_status
```

Do not broaden Owner evidence permissions or expose Admin checks/flags.

- [ ] **Step 4: Prefill form values in domain/data layer**

For a first submission:

- `legalName = business.name`;
- `operatingAddress = business.address`;
- `googleMapsUrl = buildGoogleMapsExternalUrl(profileLocation)` when usable;
- `websiteUrl = business.websiteUrl ?? ''`;
- `facebookUrl = business.facebookUrl ?? ''`;
- `organizationType = 'other'` unless a previous submission already has a more specific value;
- relationship defaults to `owner` only because this route is Owner-only, but user can change to legal representative/authorized manager where applicable;
- authority methods start empty.

Previous submission remains authoritative for resubmission fields.

- [ ] **Step 5: Run focused tests**

```bash
node --test tests/progressive-verification.test.ts tests/business-verification-owner-rpc.test.ts tests/admin-verification-mutations.test.ts
yarn typecheck
```

- [ ] **Step 6: Commit**

```bash
git add tests/progressive-verification.test.ts supabase/migrations/20260916121000_progressive_verification_context.sql src/data/businessVerificationData.ts src/domain/businessVerification.ts tests/business-verification-owner-rpc.test.ts
git -c commit.gpgsign=false commit -m "feat: prefill verification from workplace profile"
```

---

### Task C7: Simplify Business-Facing Verification UI Without Weakening Admin Checks

**Files:**
- Modify: `src/components/BusinessVerificationForm.tsx`
- Modify: `src/components/BusinessVerificationPanel.tsx`
- Modify: `src/styles.css`
- Create: `tests/business-verification-form-v2.test.ts`
- Modify: `tests/e3-business-polish.test.ts`
- Modify: `tests/e4-admin-polish.test.ts`

**Interfaces:**
- Same `submitBusinessVerification(values)` backend contract.
- Initial evidence upload is optional; `needs_info` exposes requested evidence prominently.

- [ ] **Step 1: Write failing UI tests for the approved progressive flow**

Require:

- heading `Xác minh nơi làm việc`;
- visible Workplace summary instead of editable duplicate legal/address/map/website/facebook grids;
- primary questions `Vai trò của bạn` and `Cách ShiftHuế có thể xác nhận quyền đăng ca`;
- initial draft form does not render identity-document request;
- `needs_info` renders `ShiftHuế cần bạn bổ sung` and evidence uploader;
- panel heading `Tăng độ tin cậy`;
- no copy saying verification is required before posting.

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/business-verification-form-v2.test.ts tests/e3-business-polish.test.ts tests/e4-admin-polish.test.ts
```

- [ ] **Step 3: Collapse form from four bureaucratic sections to progressive content**

Top summary (read-only):

- Workplace name;
- current public address;
- optional map/link indicators;
- verified account phone masked status;
- action `Chỉnh sửa thông tin nơi làm việc` if wiring already available from App.

Editable initial questions:

1. `Vai trò của bạn` select;
2. `Cách ShiftHuế có thể xác nhận quyền đăng ca` checklist;
3. optional `Thông tin thêm` textarea.

Do not show registration ID/legal name/operating address/link inputs on first submission; those values are prefilled into the existing payload from context.

Evidence:

- `draft`: collapsed optional action `Thêm thông tin đối chiếu` may reveal non-identity evidence uploader, but no upload is required;
- `needs_info`: show decision note and uploader expanded;
- identity evidence remains available only when existing backend/context allows it (`needs_info`), preserving current safety rule.

- [ ] **Step 4: Keep submission payload compatible**

`BusinessVerificationFormValues` still includes the existing backend fields. Hidden/prefilled values are retained in state and submitted so no Admin/storage migration needs rewriting.

Validation visible to Business should only block missing relationship/authority method; required name/address are guaranteed from Workplace context and still server-validated.

- [ ] **Step 5: Reframe panel status language**

`Chưa gửi`, `Chờ kiểm tra`, `Cần bổ sung`, `Đã xác minh` remain understandable. Remove any copy implying an unverified active Workplace cannot post.

For unverified Workplaces at 3-open-shift limit, that separate publish-limit UI in Plan B points here as a credibility/capacity benefit, not as general permission.

- [ ] **Step 6: Run verification/admin regression**

```bash
node --test tests/business-verification-form-v2.test.ts tests/business-verification-owner-rpc.test.ts tests/admin-verification-mutations.test.ts tests/e3-business-polish.test.ts tests/e4-admin-polish.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

Expected: all Admin hard-gate tests remain PASS.

- [ ] **Step 7: Commit**

```bash
git add src/components/BusinessVerificationForm.tsx src/components/BusinessVerificationPanel.tsx src/styles.css tests/business-verification-form-v2.test.ts tests/e3-business-polish.test.ts tests/e4-admin-polish.test.ts
git -c commit.gpgsign=false commit -m "feat: simplify workplace verification experience"
```

---

### Task C8: Full V2 Migration, Privacy Audit, and Production Smoke

**Files:**
- No new product files unless smoke reveals a defect.

**Interfaces:**
- Completion gate for resuming Controlled Beta acquisition.

- [ ] **Step 1: Fresh full verification**

```bash
yarn typecheck
yarn test
yarn build
git diff --check
supabase db lint --linked
```

Expected: all PASS.

- [ ] **Step 2: Apply Worker/Profile and progressive verification migrations**

Apply in order:

1. `20260916120000_worker_profile_v2.sql`
2. `20260916121000_progressive_verification_context.sql`

Never rerun cleanup.

- [ ] **Step 3: Deploy matching frontend and confirm new bundle**

Wait until production serves the deployed JS/CSS before smoke.

- [ ] **Step 4: Production smoke — Worker self profile**

With a normal Worker account:

- Account → `Hồ sơ người làm`;
- text/skills save;
- school hidden by default from Business view;
- private avatar upload/replace/remove works;
- anonymous request cannot fetch Worker Profile or private avatar;
- profile editing does not change completed/reliability fields.

- [ ] **Step 5: Production smoke — Business Worker view**

With an Owner/Manager account:

- roster shows Worker avatar/fallback + `Xem hồ sơ`;
- Business route loads basic profile;
- a Worker with booking relationship shows concrete signals/history only for this Workplace;
- a Worker without relationship (tested through authorized basic-profile call if available) does not expose reliability/history;
- no phone/email/auth metadata appears in UI or RPC payload;
- hidden school stays hidden;
- unrelated Business bookings never appear.

- [ ] **Step 6: Production smoke — verification**

With a legitimate unverified Owner:

- Workplace can continue publishing under Plan B rules without visiting verification;
- verification entry is optional `Tăng độ tin cậy`;
- form starts with Workplace summary + relationship/authority questions;
- initial submit succeeds without mandatory document upload when current backend checks permit review;
- Admin AAL2 sees same four checks and cannot verify until all four pass;
- `needs_info` asks for extra evidence and identity upload remains conditional;
- evidence stays private and retention behavior remains unchanged;
- verification success removes the verification-based 3-open-shift limit without altering marketplace restriction state.

- [ ] **Step 7: Final cross-feature smoke**

Verify production:

- `/` Public Home;
- public Shift Card/Detail;
- `/workplaces/:id`;
- verified and unverified booking;
- phone gate;
- self-business booking denial;
- attendance/reconfirm/check-in/check-out;
- cancellation/no-show/completion;
- notifications/push center;
- Account;
- Business dashboard/team/roster;
- Admin verification/restriction;
- back navigation on new Workplace/Worker routes.

- [ ] **Step 8: Final repository verification**

```bash
yarn typecheck
yarn test
yarn build
git diff --check
git status --short
```

Expected: clean working tree after final commits, all tests PASS.

- [ ] **Step 9: Resume-product checkpoint**

Once production smoke is accepted, mark **Workplace & Worker Identity V2 complete** and resume Controlled Beta acquisition with the new Business-first onboarding model. Do not add further profile/social features until beta evidence justifies them.
