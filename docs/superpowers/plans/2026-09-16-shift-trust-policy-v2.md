# Shift Identity & Trust Policy V2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Shift image/location snapshots and then safely allow active unverified Workplaces to publish, appear in discovery and receive bookings under a concurrency-safe three-open-shift limit and one-time Worker trust acknowledgement.

**Architecture:** First add a new V2 Shift mutation/read contract that preserves the current verified-only policy while introducing image/latitude/longitude/location-note snapshots and material-location notifications. Only after that foundation is deployed and Worker-facing Workplace identity/location from Plan A is production-ready, apply a separate trust-policy migration that changes publish/discovery/booking behavior, adds marketplace restriction enforcement and persists unverified Workplace acknowledgements.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, Supabase Postgres/RPC/RLS/Storage, Node test runner, existing notifications/analytics/navigation foundation, `marketplace-media` from Plan A.

**Spec:** `docs/superpowers/specs/2026-09-16-workplace-worker-identity-v2-design.md`

## Global Constraints

- Plan A must be complete and production-stable before the trust-policy flip task is applied.
- Existing Shift address remains a snapshot; V2 adds snapshot latitude/longitude/location note.
- Shift image is optional, public marketplace media, zero or one active image per Shift.
- Shift image changes are not material-notification events.
- Effective Shift location changes (`address`, `latitude`, `longitude`, `location_note`) are material for active booked Workers.
- Unverified active Workplaces may have at most 3 **future open** shifts simultaneously.
- The three-shift limit must be serialized by locking the Workplace row before count/publish decision.
- Editing an already-open Shift must not be treated as creating a fourth open Shift.
- Restricted Workplaces cannot publish, appear in discovery or accept new bookings. Existing bookings remain visible/manageable so Workers and Businesses are not stranded; Admin/business cancellation remains the mechanism to end those obligations.
- Verification status and marketplace restriction remain separate.
- Unverified means “not checked by ShiftHuế”, not “unsafe”; Worker UI is neutral except for the explicit detail/booking notice.
- Acknowledgement is one row per `(worker_id, business_id)`, owned by the authenticated Worker; it never bypasses phone/capacity/time/self-business/restriction rules.
- Preserve latest notification behavior from `20260914182000_notification_domain_events.sql` and `20260914190000_notification_material_shift_changes.sql`.
- Preserve analytics timestamps/semantics from `20260909090000_beta_analytics.sql`.
- Never rerun public-beta cleanup.

---

## File Map

**Database**
- Create: `supabase/migrations/20260916110000_shift_identity_location.sql` — additive Shift snapshot columns, V2 shift read/save/media contracts, verified-only policy retained.
- Create: `supabase/migrations/20260916111000_marketplace_trust_policy_v2.sql` — acknowledgement table, unverified 3-open-shift limit, restricted enforcement, public discovery flip, booking acknowledgement enforcement, Admin restriction RPCs.
- Test: `tests/shift-identity-location.test.ts`
- Test: `tests/marketplace-trust-policy-v2.test.ts`

**Domain/data**
- Modify: `src/domain/models.ts`
- Modify: `src/domain/businessShiftForm.ts`
- Modify: `src/domain/businessOnboarding.ts`
- Modify: `src/data/businessData.ts`
- Modify: `src/data/supabaseData.ts`
- Create: `src/domain/workplaceAcknowledgement.ts`

**UI**
- Create: `src/components/ShiftImageControl.tsx`
- Create: `src/components/UnverifiedWorkplaceNotice.tsx`
- Create: `src/components/UnverifiedBookingModal.tsx`
- Modify: `src/components/BusinessShiftEditor.tsx`
- Modify: `src/components/ShiftCard.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

**Admin enforcement**
- Modify: `src/data/adminVerificationData.ts`
- Modify: `src/components/AdminBusinessVerificationCase.tsx`
- Modify: `tests/admin-verification-mutations.test.ts`

**Regression**
- Create: `tests/business-shift-editor-v2.test.ts`
- Modify: `tests/business-shift-form.test.ts`
- Modify: `tests/business-onboarding.test.ts`
- Modify: `tests/public-home-ui.test.ts`
- Modify: `tests/booking.test.ts`
- Modify: `tests/notification-domain-events.test.ts`
- Modify: `tests/notification-material-shifts.test.ts`
- Modify: `tests/e1-product-polish.test.ts`

---

### Task B1: Add Shift Location/Image Snapshot Schema Without Changing Trust Policy

**Files:**
- Create: `tests/shift-identity-location.test.ts`
- Create: `supabase/migrations/20260916110000_shift_identity_location.sql`

**Interfaces:**
- Adds `shifts.latitude`, `longitude`, `location_note`, `image_path`.
- Produces `save_business_shift_v2(...) returns uuid` with current verified-only publish guard.
- Produces `prepare_shift_image_upload(p_shift_id uuid) returns text`.
- Produces `finalize_shift_image_upload(p_shift_id uuid,p_storage_path text) returns text` where return value is previous active image path or null.
- Produces `clear_shift_image(p_shift_id uuid) returns text`.

- [ ] **Step 1: Write failing migration/source contract tests**

```ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916110000_shift_identity_location.sql', import.meta.url),
  'utf8',
)

test('shift identity migration adds nullable snapshot fields', () => {
  assert.match(migration, /add column if not exists latitude double precision/)
  assert.match(migration, /add column if not exists longitude double precision/)
  assert.match(migration, /add column if not exists location_note text/)
  assert.match(migration, /add column if not exists image_path text/)
})

test('v2 save keeps verified-only publish policy before the policy flip', () => {
  const section = migration.slice(migration.indexOf('create or replace function public.save_business_shift_v2'))
  assert.match(section, /BUSINESS_NOT_VERIFIED/)
  assert.match(section, /v_existing\.latitude is distinct from v_updated\.latitude/)
  assert.match(section, /v_existing\.longitude is distinct from v_updated\.longitude/)
  assert.match(section, /v_existing\.location_note is distinct from v_updated\.location_note/)
  assert.doesNotMatch(section, /image_path is distinct from v_updated\.image_path/)
})
```

- [ ] **Step 2: Run focused test and confirm RED**

```bash
node --test tests/shift-identity-location.test.ts
```

Expected: FAIL because migration does not exist.

- [ ] **Step 3: Add nullable Shift fields and range constraints**

```sql
alter table public.shifts
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_note text,
  add column if not exists image_path text;

alter table public.shifts
  add constraint shifts_latitude_range
    check (latitude is null or latitude between -90 and 90),
  add constraint shifts_longitude_range
    check (longitude is null or longitude between -180 and 180),
  add constraint shifts_location_pair
    check ((latitude is null) = (longitude is null));
```

Do not backfill coordinates by guessing from address. Existing rows stay address-only until explicitly enriched.

- [ ] **Step 4: Create `save_business_shift_v2` from the latest material-notification behavior**

Use a new RPC name in B1 so applying this migration cannot break the currently deployed frontend. Signature:

```sql
public.save_business_shift_v2(
  p_business_id uuid,
  p_shift_id uuid,
  p_job_type public.job_type,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_slots_total integer,
  p_pay_amount_vnd integer,
  p_address text,
  p_latitude double precision,
  p_longitude double precision,
  p_location_note text,
  p_requirements text[],
  p_benefits text[],
  p_publish boolean
) returns uuid
```

The body must preserve all guards and notification behavior from the latest `save_business_shift` in `20260914190000_notification_material_shift_changes.sql`, including membership, time, slot, pay, booked-slot validation, published timestamp and affected-Worker notifications.

During B1 retain this exact publish guard:

```sql
if p_publish and not v_business_verified then
  raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_VERIFIED';
end if;
```

Validate location pairing/ranges. On insert/update persist `latitude`, `longitude`, `nullif(trim(coalesce(p_location_note,'')),'')`.

Material comparison becomes:

```sql
v_material_changed :=
  v_existing.starts_at is distinct from v_updated.starts_at
  or v_existing.ends_at is distinct from v_updated.ends_at
  or v_existing.address is distinct from v_updated.address
  or v_existing.latitude is distinct from v_updated.latitude
  or v_existing.longitude is distinct from v_updated.longitude
  or v_existing.location_note is distinct from v_updated.location_note
  or v_existing.pay_amount_vnd is distinct from v_updated.pay_amount_vnd;
```

Do not include image path.

- [ ] **Step 5: Add Shift image upload authorization contracts**

`prepare_shift_image_upload`:

- requires Owner/Manager of the Shift's Workplace;
- rejects locked/completed/cancelled Shift;
- returns server-generated `shifts/<shiftId>/<uuid>.webp`;
- never mutates `image_path` before upload exists.

Add a Storage INSERT/DELETE policy to `marketplace-media` that permits paths under `shifts/<shiftId>/...` only when the authenticated user currently manages that Shift's Workplace. Do not loosen Workplace media policies.

`finalize_shift_image_upload` verifies membership, canonical prefix, and `storage.objects` existence before updating `shifts.image_path`; returns the previous path so the client may delete it after successful replacement.

`clear_shift_image` checks membership, sets `image_path=null`, returns old path.

- [ ] **Step 6: Extend read RPCs while retaining verified-only discovery**

Replace return shapes for `get_open_shifts`, `get_my_bookings`, and `get_business_shifts` to add:

```text
shift_latitude double precision
shift_longitude double precision
shift_location_note text
shift_image_path text
business_avatar_path text
business_cover_path text
business_category text
business_verification_status text
business_marketplace_status text
```

Existing frontend ignores unknown fields, so DB can deploy before new UI. `get_open_shifts` **must still contain** `and b.is_verified` in this migration.

- [ ] **Step 7: Run focused tests**

```bash
node --test tests/shift-identity-location.test.ts
```

Expected: PASS.

- [ ] **Step 8: Run full database/source regression**

```bash
yarn test
git diff --check
```

- [ ] **Step 9: Commit**

```bash
git add tests/shift-identity-location.test.ts supabase/migrations/20260916110000_shift_identity_location.sql
git -c commit.gpgsign=false commit -m "feat: add shift identity location foundation"
```

---

### Task B2: Shift Domain/Data Contracts and Location Inheritance

**Files:**
- Modify: `src/domain/models.ts`
- Modify: `src/domain/businessShiftForm.ts`
- Modify: `src/data/businessData.ts`
- Modify: `src/data/supabaseData.ts`
- Modify: `tests/business-shift-form.test.ts`
- Create: `tests/shift-location-domain.test.ts`

**Interfaces:**
- `Shift` gains optional `latitude`, `longitude`, `locationNote`, `imagePath`.
- `BusinessShiftFormValues` gains nullable coordinates and location note.
- `ShiftMutationInput` carries location snapshot.
- `saveBusinessShift` calls `save_business_shift_v2` after this task.

- [ ] **Step 1: Write failing domain tests**

```ts
const values = createNewBusinessShiftFormValues({
  address: '14 Nguyễn Huệ, Huế', latitude: 16.46, longitude: 107.59,
})
assert.equal(values.address, '14 Nguyễn Huệ, Huế')
assert.equal(values.latitude, 16.46)
assert.equal(values.longitude, 107.59)

const input = toShiftMutationInput({ ...validValues, latitude: 16.46, longitude: 107.59, locationNote: 'Lối vào bên hông' })
assert.equal(input.locationNote, 'Lối vào bên hông')
```

Also test one coordinate without the other returns `Chọn đầy đủ vị trí trên bản đồ hoặc bỏ vị trí đã chọn.`

- [ ] **Step 2: Run focused tests and confirm RED**

```bash
node --test tests/shift-location-domain.test.ts tests/business-shift-form.test.ts
```

- [ ] **Step 3: Extend types and pure form transforms**

Add to `BusinessShiftFormValues`:

```ts
latitude: number | null
longitude: number | null
locationNote: string
```

Add same normalized values to `ShiftMutationInput`.

`shiftToBusinessShiftFormValues` maps legacy missing coordinates to null and missing note to empty string.

`toShiftMutationInput` trims `locationNote` and carries coordinates unchanged.

Create a helper:

```ts
export function createNewBusinessShiftLocation(business: Business) {
  return {
    address: business.address,
    latitude: business.latitude ?? null,
    longitude: business.longitude ?? null,
    locationNote: '',
  }
}
```

- [ ] **Step 4: Extend row mappers and save adapter**

Map new nullable row columns into `Shift`. Update `saveBusinessShift` RPC name to `save_business_shift_v2` and pass:

```ts
p_latitude: input.latitude,
p_longitude: input.longitude,
p_location_note: input.locationNote || null,
```

Keep public Business contact fields blank in feed mappings.

- [ ] **Step 5: Run focused + typecheck**

```bash
node --test tests/shift-location-domain.test.ts tests/business-shift-form.test.ts
yarn typecheck
```

- [ ] **Step 6: Commit**

```bash
git add src/domain/models.ts src/domain/businessShiftForm.ts src/data/businessData.ts src/data/supabaseData.ts tests/business-shift-form.test.ts tests/shift-location-domain.test.ts
git -c commit.gpgsign=false commit -m "feat: add shift location snapshot contracts"
```

---

### Task B3: Shift Editor Image and Location Override UX

**Files:**
- Create: `src/components/ShiftImageControl.tsx`
- Modify: `src/components/BusinessShiftEditor.tsx`
- Modify: `src/App.tsx`
- Modify: `src/data/businessData.ts`
- Modify: `src/styles.css`
- Create: `tests/business-shift-editor-v2.test.ts`

**Interfaces:**
- `BusinessShiftEditor.onSave(values,publish,imageChange)` where `imageChange` is `{ file?: File; remove?: boolean }`.
- Uses `WorkplaceLocationPicker` from Plan A for explicit override.
- Data layer adds `uploadShiftImage(shiftId,file)` and `clearShiftImage(shiftId)`.

- [ ] **Step 1: Add failing UI source tests**

Require:

```ts
assert.match(editorSource, /Ảnh ca/)
assert.match(editorSource, /Không bắt buộc/)
assert.match(editorSource, /Mặc định ShiftHuế sẽ dùng ảnh của/)
assert.match(editorSource, /Đổi địa điểm cho ca này/)
assert.match(editorSource, /Dùng địa điểm của nơi làm việc/)
```

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/business-shift-editor-v2.test.ts
```

- [ ] **Step 3: Implement `ShiftImageControl`**

One-file selection only. Validate/normalize with `prepareMarketplaceImage`. Show local object-URL preview, `Dùng ảnh khác`, `Xóa ảnh`. Do not upload merely on file selection.

- [ ] **Step 4: Update Shift editor without adding a fourth section**

Section 1 adds optional image control after description.

Section 3 initially shows current Workplace location and `WorkplaceMapPreview`. `Đổi địa điểm cho ca này` reveals address, map pin picker and optional `Ghi chú tìm đường`. `Dùng địa điểm của nơi làm việc` resets address/coordinates from current membership Business and clears the note.

Existing Shift edit always starts from its own snapshot, not the Workplace's current location.

- [ ] **Step 5: Implement robust new-Shift save sequence**

When a new Shift has an image selected:

1. call `save_business_shift_v2(..., p_publish=false)` to obtain Shift ID;
2. upload/finalize image using that Shift ID;
3. if user requested publish, call `save_business_shift_v2` again with same form values and `p_publish=true`;
4. navigate to the Shift route.

If image upload fails, keep the created draft and show a retryable message; never create a duplicate Shift.

When no image is selected, preserve the current one-call save/publish path.

For an existing Shift, save fields first, then replace/clear image. Image-only changes do not notify Workers.

- [ ] **Step 6: Implement shift media adapters**

`uploadShiftImage`:

```ts
const { data: storagePath } = await supabase.rpc('prepare_shift_image_upload', { p_shift_id: shiftId })
const file = await prepareMarketplaceImage(rawFile)
await supabase.storage.from('marketplace-media').upload(storagePath, file, { contentType: 'image/webp', upsert: false })
const { data: previousPath } = await supabase.rpc('finalize_shift_image_upload', {
  p_shift_id: shiftId,
  p_storage_path: storagePath,
})
if (previousPath) await supabase.storage.from('marketplace-media').remove([previousPath])
```

Handle errors so a failed object cleanup does not roll back the successful DB reference change.

- [ ] **Step 7: Run focused/full tests**

```bash
node --test tests/business-shift-editor-v2.test.ts tests/shift-location-domain.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 8: Commit**

```bash
git add src/components/ShiftImageControl.tsx src/components/BusinessShiftEditor.tsx src/App.tsx src/data/businessData.ts src/styles.css tests/business-shift-editor-v2.test.ts
git -c commit.gpgsign=false commit -m "feat: add shift media and location override"
```

---

### Task B4: Shift Card and Detail V2 Presentation While Policy Is Still Verified-Only

**Files:**
- Modify: `src/components/ShiftCard.tsx`
- Create: `src/components/UnverifiedWorkplaceNotice.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/e1-product-polish.test.ts`
- Modify: `tests/public-home-ui.test.ts`

**Interfaces:**
- Shift image priority: shift image → Workplace cover/avatar → fallback.
- `UnverifiedWorkplaceNotice` exists before unverified inventory is opened, so the policy flip does not require a large UI deploy.

- [ ] **Step 1: Write failing presentation tests**

Require Shift Card to resolve shift image before Workplace cover, Workplace identity to link separately, Shift Detail to render map + richer Workplace preview, and notice copy exactly:

`Nơi làm việc này chưa được ShiftHuế xác minh`

`Hãy xem kỹ thông tin nơi làm việc, địa điểm và công việc trước khi nhận ca. Không chuyển tiền hoặc đặt cọc để được nhận ca.`

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/e1-product-polish.test.ts tests/public-home-ui.test.ts
```

- [ ] **Step 3: Implement presentation**

Card stays compact: image must not dominate pay/time/title. Unverified label is neutral. Detail adds image, map, Workplace profile link and notice conditional on `trustPresentation === 'unverified'`.

At this checkpoint public feed still only returns verified Workplaces, but component support for unverified is production-ready.

- [ ] **Step 4: Run full regression and deploy B1 checkpoint**

```bash
yarn typecheck
yarn test
yarn build
git diff --check
supabase db lint --linked
```

Apply `20260916110000_shift_identity_location.sql`, deploy frontend, smoke existing verified Shift editing/bookings and material location notifications. Do **not** apply the trust-policy migration yet.

- [ ] **Step 5: Commit presentation changes**

```bash
git add src/components/ShiftCard.tsx src/components/UnverifiedWorkplaceNotice.tsx src/App.tsx src/styles.css tests/e1-product-polish.test.ts tests/public-home-ui.test.ts
git -c commit.gpgsign=false commit -m "feat: enrich shift identity presentation"
```

---

### Task B5: Trust Policy Migration — Unverified Publish, Restricted State, and Three-Shift Limit

**Files:**
- Create: `tests/marketplace-trust-policy-v2.test.ts`
- Create: `supabase/migrations/20260916111000_marketplace_trust_policy_v2.sql`
- Modify: `src/domain/businessOnboarding.ts`
- Modify: `tests/business-onboarding.test.ts`

**Interfaces:**
- Replaces `save_business_shift_v2` trust semantics.
- Replaces legacy `save_business_shift` trust semantics for older deployed clients during rollout.
- Replaces `get_open_shifts` verified predicate with active marketplace predicate.
- Replaces `book_shift` with marketplace restriction + acknowledgement guard while preserving all latest notification/phone/capacity/self-booking behavior.
- Adds `worker_workplace_acknowledgements` and RPC `acknowledge_unverified_workplace(uuid)`.

- [ ] **Step 1: Write failing migration tests for exact policy**

```ts
test('unverified publish limit locks workplace row before counting future open shifts', () => {
  const save = section('create or replace function public.save_business_shift_v2')
  assert.match(save, /for update/)
  assert.match(save, /UNVERIFIED_OPEN_SHIFT_LIMIT/)
  assert.match(save, /status = 'open'/)
  assert.match(save, /starts_at > now\(\)/)
  assert.match(save, />= 3/)
  assert.doesNotMatch(save, /BUSINESS_NOT_VERIFIED/)
})

test('public discovery is active-state based rather than verified-only', () => {
  const feed = section('create or replace function public.get_open_shifts')
  assert.match(feed, /b\.marketplace_status = 'active'/)
  assert.doesNotMatch(feed, /and b\.is_verified/)
})

test('booking keeps existing guards and requires acknowledgement only for unverified workplace', () => {
  const booking = section('create or replace function public.book_shift')
  assert.match(booking, /require_verified_phone/)
  assert.match(booking, /SELF_BUSINESS_BOOKING_NOT_ALLOWED/)
  assert.match(booking, /SHIFT_FULL/)
  assert.match(booking, /WORKPLACE_RESTRICTED/)
  assert.match(booking, /UNVERIFIED_WORKPLACE_ACK_REQUIRED/)
  assert.match(booking, /create_user_notification/)
  assert.match(booking, /notify_business_operators/)
})
```

- [ ] **Step 2: Run and confirm RED**

```bash
node --test tests/marketplace-trust-policy-v2.test.ts
```

- [ ] **Step 3: Add acknowledgement table/RPC**

```sql
create table public.worker_workplace_acknowledgements (
  worker_id uuid not null references public.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (worker_id, business_id)
);

alter table public.worker_workplace_acknowledgements enable row level security;
revoke all on table public.worker_workplace_acknowledgements from public, anon, authenticated;
```

Do not grant raw table access. Mutation RPC:

```sql
create or replace function public.acknowledge_unverified_workplace(p_business_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if not exists (
    select 1 from public.businesses b
    where b.id = p_business_id and b.marketplace_status = 'active'
  ) then
    raise exception using errcode = 'P0001', message = 'WORKPLACE_UNAVAILABLE';
  end if;
  insert into public.worker_workplace_acknowledgements(worker_id,business_id)
  values (auth.uid(), p_business_id)
  on conflict (worker_id,business_id)
  do update set acknowledged_at = excluded.acknowledged_at;
end;
$$;
```

- [ ] **Step 4: Replace publish semantics with row-locked limit**

At start of publish path, lock the Workplace row:

```sql
select b.is_verified, b.marketplace_status
into v_business_verified, v_marketplace_status
from public.businesses b
where b.id = p_business_id
for update;

if p_publish and v_marketplace_status <> 'active' then
  raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
end if;
```

Only when the operation transitions a non-open/new Shift into open and Workplace is unverified, count other future open Shifts under the same already-held Workplace lock:

```sql
if p_publish
  and not v_business_verified
  and (v_existing.id is null or v_existing.status <> 'open') then
  select count(*)::integer into v_open_future_count
  from public.shifts s
  where s.business_id = p_business_id
    and s.status = 'open'
    and s.starts_at > now();

  if v_open_future_count >= 3 then
    raise exception using errcode = 'P0001', message = 'UNVERIFIED_OPEN_SHIFT_LIMIT';
  end if;
end if;
```

For the insert path where `v_existing` is not available, use a separate boolean `v_was_open := false`; for update set it from loaded row before this block. Do not reference an uninitialized composite field.

Apply equivalent trust behavior to the legacy same-signature `save_business_shift` so an older frontend during rolling deploy cannot bypass restriction or remain blocked by verification. Preserve its latest notification behavior.

- [ ] **Step 5: Change discovery and booking**

`get_open_shifts`:

- remove `and b.is_verified`;
- require `b.marketplace_status='active'`;
- continue self-business exclusion;
- return public verification status/trust fields from Plan A/B1.

`book_shift` must start from the exact latest notification-domain function and add after loading the Shift:

```sql
select b.is_verified, b.marketplace_status
into v_business_verified, v_marketplace_status
from public.businesses b
where b.id = v_shift.business_id;

if v_marketplace_status <> 'active' then
  raise exception using errcode = 'P0001', message = 'WORKPLACE_RESTRICTED';
end if;

if not v_business_verified and not exists (
  select 1
  from public.worker_workplace_acknowledgements a
  where a.worker_id = v_user_id
    and a.business_id = v_shift.business_id
) then
  raise exception using errcode = 'P0001', message = 'UNVERIFIED_WORKPLACE_ACK_REQUIRED';
end if;
```

Keep phone verification, self-business, duplicate, capacity, time, booking insert and both notification paths unchanged.

Existing My Shifts reads do not filter restricted Workplaces; existing obligations remain visible.

- [ ] **Step 6: Change client capability model**

`getBusinessCapabilities` takes `marketplaceStatus` instead of using verification as permission:

```ts
export function getBusinessCapabilities({ memberRole, marketplaceStatus }: {
  memberRole: string
  marketplaceStatus: WorkplaceMarketplaceStatus
}): BusinessCapabilities {
  const canOperate = isBusinessOperatorRole(memberRole)
  return {
    canOperate,
    canManageTeam: memberRole === 'owner',
    canPublish: canOperate && marketplaceStatus === 'active',
  }
}
```

Verified status remains presentation/limit metadata, not `canPublish`.

Update tests: unverified active Owner/Manager can publish; restricted cannot; legacy `member` still cannot operate.

- [ ] **Step 7: Run focused migration/domain tests**

```bash
node --test tests/marketplace-trust-policy-v2.test.ts tests/business-onboarding.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add tests/marketplace-trust-policy-v2.test.ts supabase/migrations/20260916111000_marketplace_trust_policy_v2.sql src/domain/businessOnboarding.ts tests/business-onboarding.test.ts
git -c commit.gpgsign=false commit -m "feat: allow controlled unverified shift publishing"
```

---

### Task B6: Worker Acknowledgement Modal and Retry Booking Flow

**Files:**
- Create: `src/domain/workplaceAcknowledgement.ts`
- Create: `src/components/UnverifiedBookingModal.tsx`
- Modify: `src/data/supabaseData.ts`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/booking.test.ts`
- Modify: `tests/e1-product-polish.test.ts`

**Interfaces:**
- Adds `acknowledgeUnverifiedWorkplace(businessId)`.
- Recognizes backend error `UNVERIFIED_WORKPLACE_ACK_REQUIRED`.
- Modal actions exactly `Xem lại` and `Vẫn nhận ca`.

- [ ] **Step 1: Write failing tests**

Test error recognizer:

```ts
assert.equal(isUnverifiedWorkplaceAckRequired(new Error('UNVERIFIED_WORKPLACE_ACK_REQUIRED')), true)
```

Source tests require modal copy and ensure confirmation does not call booking until acknowledgement succeeds.

- [ ] **Step 2: Run focused tests and confirm RED**

```bash
node --test tests/booking.test.ts tests/e1-product-polish.test.ts
```

- [ ] **Step 3: Implement domain/data helpers**

```ts
export function isUnverifiedWorkplaceAckRequired(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).includes('UNVERIFIED_WORKPLACE_ACK_REQUIRED')
}
```

Data RPC:

```ts
export async function acknowledgeUnverifiedWorkplace(businessId: string) {
  const { error } = await getSupabaseClient().rpc('acknowledge_unverified_workplace', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
}
```

- [ ] **Step 4: Implement modal**

Copy:

**Kiểm tra trước khi nhận ca**

`Nơi làm việc này chưa được ShiftHuế xác minh. Hãy xem kỹ thông tin nơi làm việc, địa điểm và công việc. Không chuyển tiền hoặc đặt cọc để được nhận ca.`

Actions:

- secondary `Xem lại` closes modal and stays on detail;
- primary `Vẫn nhận ca` persists acknowledgement then retries the same pending booking once.

Do not add a checkbox or legalistic waiver language.

- [ ] **Step 5: Wire booking retry in `App.tsx`**

On `bookShift` error:

- existing phone-gate handling keeps priority for phone errors;
- if ack-required, store `{ shiftId, businessId }` in modal state and open modal;
- confirm calls acknowledgement RPC then the normal booking handler again;
- all authoritative booking errors after retry use existing error presentation.

Clear pending acknowledgement state on logout/route teardown to prevent cross-session actions.

- [ ] **Step 6: Run focused/full regression**

```bash
node --test tests/booking.test.ts tests/e1-product-polish.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 7: Commit**

```bash
git add src/domain/workplaceAcknowledgement.ts src/components/UnverifiedBookingModal.tsx src/data/supabaseData.ts src/App.tsx src/styles.css tests/booking.test.ts tests/e1-product-polish.test.ts
git -c commit.gpgsign=false commit -m "feat: add unverified workplace booking acknowledgement"
```

---

### Task B7: Explain the Three-Open-Shift Limit in Business UX

**Files:**
- Modify: `src/data/businessData.ts`
- Modify: `src/components/BusinessShiftEditor.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/business-shift-editor-v2.test.ts`

**Interfaces:**
- Maps `UNVERIFIED_OPEN_SHIFT_LIMIT` to a structured UI state, not a generic error.
- Actions: `Xác minh nơi làm việc` and `Đóng`.

- [ ] **Step 1: Add failing error/copy tests**

Require exact natural copy:

`Bạn đang có 3 ca đang mở`

`Xác minh nơi làm việc để có thể đăng thêm ca.`

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/business-shift-editor-v2.test.ts
```

- [ ] **Step 3: Implement limit UI**

Do not pre-disable `Đăng ca` based on a client-side count. Let authoritative RPC decide. On stable error, show compact modal/callout with:

- `Xác minh nơi làm việc` → current verification route;
- `Đóng` → returns to editor with form intact.

Restricted error uses separate copy: `Nơi làm việc này đang bị hạn chế đăng ca. Liên hệ ShiftHuế nếu bạn cần kiểm tra lại.` It must not be described as a verification failure.

- [ ] **Step 4: Run regression**

```bash
node --test tests/business-shift-editor-v2.test.ts
yarn typecheck
yarn test
```

- [ ] **Step 5: Commit**

```bash
git add src/data/businessData.ts src/components/BusinessShiftEditor.tsx src/App.tsx src/styles.css tests/business-shift-editor-v2.test.ts
git -c commit.gpgsign=false commit -m "feat: explain unverified shift publishing limit"
```

---

### Task B8: Independent Admin Marketplace Restriction Controls

**Files:**
- Modify: `supabase/migrations/20260916111000_marketplace_trust_policy_v2.sql`
- Modify: `src/data/adminVerificationData.ts`
- Modify: `src/components/AdminBusinessVerificationCase.tsx`
- Modify: `tests/admin-verification-mutations.test.ts`
- Modify: `tests/e4-admin-polish.test.ts`

**Interfaces:**
- Adds `restrict_business_marketplace(p_business_id uuid,p_note text)`.
- Adds `restore_business_marketplace(p_business_id uuid,p_note text)`.
- Requires existing Admin AAL2 helper and records a verification/admin event without changing `is_verified` automatically.

- [ ] **Step 1: Add failing Admin contract tests**

Assert both mutations call `require_verification_admin_aal2()`, update only `marketplace_status`, require non-empty note, and do not set `is_verified`.

- [ ] **Step 2: Confirm RED**

```bash
node --test tests/admin-verification-mutations.test.ts tests/e4-admin-polish.test.ts
```

- [ ] **Step 3: Add server mutations**

Both functions:

- require Admin AAL2;
- lock target Business;
- require trimmed note;
- update `marketplace_status` to `restricted` or `active`;
- append a non-sensitive admin/verification event such as `marketplace_restricted` / `marketplace_restored` with note available only in Admin detail;
- never alter verification check statuses or evidence retention.

Restriction does not silently cancel existing bookings. Admin can use existing cancellation/enforcement actions where necessary.

- [ ] **Step 4: Add Admin UI**

Show current marketplace status distinctly from verification. Actions require confirmation + note. Use direct Vietnamese: `Hạn chế nơi làm việc` / `Cho hoạt động lại`.

- [ ] **Step 5: Run focused/full tests**

```bash
node --test tests/admin-verification-mutations.test.ts tests/e4-admin-polish.test.ts
yarn typecheck
yarn test
```

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260916111000_marketplace_trust_policy_v2.sql src/data/adminVerificationData.ts src/components/AdminBusinessVerificationCase.tsx tests/admin-verification-mutations.test.ts tests/e4-admin-polish.test.ts
git -c commit.gpgsign=false commit -m "feat: add independent workplace restriction controls"
```

---

### Task B9: Trust-Policy Migration and Production Smoke

**Files:**
- No new product files unless smoke finds a defect.

**Interfaces:**
- This is the actual marketplace policy flip checkpoint.

- [ ] **Step 1: Fresh pre-flip verification**

```bash
yarn typecheck
yarn test
yarn build
git diff --check
supabase db lint --linked
```

Expected: all PASS and Plan A/B1 UI already deployed.

- [ ] **Step 2: Verify production prerequisites before applying B2 migration**

Manually confirm production already has:

- public Workplace Profile;
- Shift Detail Workplace identity;
- map/address presentation;
- neutral unverified notice component in deployed bundle;
- Business profile editing;
- Shift V2 mutation contract/frontend.

If any is missing, stop. Do not expose unverified inventory yet.

- [ ] **Step 3: Apply `20260916111000_marketplace_trust_policy_v2.sql`**

Do not rerun cleanup. Verify migration applies once.

- [ ] **Step 4: Deploy matching frontend bundle**

Confirm production serves the new JS/CSS bundle before user-flow smoke.

- [ ] **Step 5: Production smoke — unverified Workplace**

Using a controlled legitimate test Workplace/account through normal UI:

1. confirm unverified active Workplace can publish shift #1, #2, #3;
2. confirm attempt to publish a fourth future open Shift returns the approved limit UX;
3. edit one of the already-open three and confirm edit is allowed;
4. anonymous feed/profile/detail shows those active unverified shifts with neutral trust state;
5. first Worker booking receives acknowledgement prompt;
6. `Xem lại` does not book;
7. `Vẫn nhận ca` records acknowledgement then books through normal phone/capacity rules;
8. a second Shift from the same Workplace does not repeat the prompt.

Clean up only through normal cancellation/admin operations; never broad-delete marketplace data.

- [ ] **Step 6: Production smoke — verified Workplace**

Confirm existing verified Business can publish beyond three future open Shifts subject to normal product rules, and current notification/booking flows still work.

- [ ] **Step 7: Production smoke — restricted Workplace**

Restrict a controlled test Workplace with Admin AAL2:

- it disappears from public discovery;
- new publish fails;
- direct new booking fails;
- existing Worker My Shifts entry remains visible/manageable;
- restore action returns marketplace participation without automatically changing verification status.

- [ ] **Step 8: Material-location notification smoke**

For a published Shift with an active booking, change coordinates/location note through Business UI and confirm exactly one material-change notification. Change only image and confirm no material-change notification.

- [ ] **Step 9: Final Plan B checkpoint**

Run again:

```bash
yarn typecheck
yarn test
yarn build
git diff --check
git status --short
```

Record Plan B as stable before starting Worker Profile work.
