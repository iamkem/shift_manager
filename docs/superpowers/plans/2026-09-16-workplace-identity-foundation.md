# Workplace Identity Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add public Workplace identity, media and precise location to ShiftHuế while keeping the current verified-only shift publish/discovery policy unchanged.

**Architecture:** Extend `businesses` additively, introduce normalized public Workplace media metadata and narrow public/profile mutation RPCs, then add `/workplaces/:businessId` plus Business profile editing. Public media is stored in a dedicated public Supabase bucket with authenticated ownership-controlled writes; location is stored as provider-independent address/latitude/longitude and maps are presentation-only.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, Supabase Postgres/RPC/RLS/Storage, Node test runner, existing URL navigation layer, Google Maps Embed and lazily loaded Maps JavaScript only inside the explicit location picker.

**Spec:** `docs/superpowers/specs/2026-09-16-workplace-worker-identity-v2-design.md`

## Global Constraints

- Keep table `public.businesses`; do not rename it.
- Keep verified-only publish/discovery behavior throughout this plan.
- Existing production rows must remain valid with null category/description/coordinates/media.
- Never expose `contact_name`, `contact_phone`, owners/managers, invites, verification submissions/evidence, admin flags or notes through public Workplace contracts.
- `marketplace-media` is public-read by intent; write/delete is Owner/Manager controlled.
- Verification bucket remains private and untouched.
- Workplace images are optional and have graceful placeholders.
- Workplace avatar: max 1 active; cover: max 1 active; gallery: max 6 active.
- Marketplace media accepts JPEG, PNG and WebP only; no SVG.
- Public maps always have text address fallback and external-map action.
- Do not load interactive Google Maps JS until Business explicitly opens the location picker.
- Maintain existing warm cream / green / terracotta UI and natural Vietnamese copy.

---

## File Map

**Database / storage**
- Create: `supabase/migrations/20260916100000_workplace_identity_foundation.sql` — additive Workplace fields, media metadata, storage bucket/policies and profile RPCs.
- Create: `supabase/migrations/20260916100500_workplace_profile_analytics.sql` — add one session-level `workplace_profile_viewed` event without widening analytics identity data.
- Test: `tests/workplace-identity-foundation.test.ts` — schema/privacy/storage contract tests.

**Domain / data**
- Create: `src/domain/workplace.ts` — category, trust presentation, media/location helpers and edit validation.
- Create: `src/data/workplaceData.ts` — public Workplace reads, Business edit/media RPC adapters.
- Create: `src/lib/marketplaceMedia.ts` — public URL resolution and client image normalization.
- Create: `src/lib/maps.ts` — embed/external URLs and lazy Maps JS loader.
- Modify: `src/domain/models.ts` — additive Workplace presentation fields on `Business`.
- Modify: `src/data/businessData.ts` — richer membership mapping.
- Modify: `src/data/supabaseData.ts` — richer public feed mapping without policy change.

**Navigation / UI**
- Modify: `src/domain/navigation.ts` — public Workplace and Business Workplace editor routes.
- Create: `src/components/MarketplaceImage.tsx` — stable image/fallback primitive.
- Create: `src/components/WorkplaceIdentity.tsx` — reusable avatar/name/trust presentation.
- Create: `src/components/WorkplaceMapPreview.tsx` — compact accessible public map.
- Create: `src/components/WorkplaceProfile.tsx` — anonymous public profile page.
- Create: `src/components/WorkplaceEditor.tsx` — public profile fields/media/location editor.
- Create: `src/components/WorkplaceLocationPicker.tsx` — on-demand interactive map pin picker.
- Modify: `src/components/ShiftCard.tsx` — compact Workplace visual/link; still verified inventory only.
- Modify: `src/components/BusinessDashboard.tsx` — identity header/edit entry.
- Modify: `src/App.tsx` — route/data/action wiring.
- Modify: `src/styles.css` — V2 Workplace profile/editor/card styles.

**Regression tests**
- Create: `tests/workplace-ui.test.ts`
- Create: `tests/workplace-profile-analytics-migration.test.ts`
- Modify: `tests/analytics.test.ts`
- Modify: `src/domain/analytics.ts`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/e1-product-polish.test.ts`
- Modify: `.env.example` — document public `VITE_GOOGLE_MAPS_API_KEY` only.

---

### Task A1: Additive Workplace Schema and Public Media Storage

**Files:**
- Create: `tests/workplace-identity-foundation.test.ts`
- Create: `supabase/migrations/20260916100000_workplace_identity_foundation.sql`

**Interfaces:**
- Produces table fields: `businesses.category`, `description`, `latitude`, `longitude`, `facebook_url`, `website_url`, `marketplace_status`.
- Produces table: `workplace_media(id, business_id, kind, storage_path, status, sort_order, created_by, created_at, updated_at)`.
- Produces bucket: `marketplace-media` public read, 5 MiB max, JPEG/PNG/WebP.
- Produces server helpers used later: `is_business_operator(uuid)`, `prepare_workplace_media_upload(uuid,text,text)`, `finalize_workplace_media_upload(uuid) returns text[]`, `abort_workplace_media_upload(uuid)`, `remove_workplace_media(uuid) returns text`.

- [ ] **Step 1: Write the failing migration contract tests**

Add source-level tests that assert the migration contains the exact privacy/limit primitives:

```ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const migration = readFileSync(
  new URL('../supabase/migrations/20260916100000_workplace_identity_foundation.sql', import.meta.url),
  'utf8',
)

test('workplace identity schema is additive and separates marketplace restriction from verification', () => {
  assert.match(migration, /add column if not exists marketplace_status text not null default 'active'/)
  assert.match(migration, /check \(marketplace_status in \('active','restricted'\)\)/)
  assert.match(migration, /add column if not exists latitude double precision/)
  assert.match(migration, /add column if not exists longitude double precision/)
})

test('marketplace media is public-read by intent but write ownership is membership checked', () => {
  assert.match(migration, /'marketplace-media'/)
  assert.match(migration, /public, file_size_limit, allowed_mime_types/)
  assert.match(migration, /array\['image\/jpeg','image\/png','image\/webp'\]/)
  assert.match(migration, /is_business_operator/)
  assert.match(migration, /business_id = wm\.business_id/)
})

test('workplace media activation enforces one avatar one cover and six gallery images', () => {
  assert.match(migration, /WORKPLACE_MEDIA_GALLERY_LIMIT/)
  assert.match(migration, /kind = 'gallery'/)
  assert.match(migration, />= 6/)
  assert.match(migration, /kind in \('avatar','cover'\)/)
})
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run:

```bash
node --test tests/workplace-identity-foundation.test.ts
```

Expected: FAIL because the migration does not exist.

- [ ] **Step 3: Create the additive migration**

Use this schema shape exactly:

```sql
alter table public.businesses
  add column if not exists category text,
  add column if not exists description text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists facebook_url text,
  add column if not exists website_url text,
  add column if not exists marketplace_status text not null default 'active'
    check (marketplace_status in ('active','restricted'));

alter table public.businesses
  add constraint businesses_latitude_range
    check (latitude is null or latitude between -90 and 90),
  add constraint businesses_longitude_range
    check (longitude is null or longitude between -180 and 180);

create table public.workplace_media (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('avatar','cover','gallery')),
  storage_path text not null unique,
  status text not null default 'pending' check (status in ('pending','active')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_by uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index workplace_media_one_active_avatar
  on public.workplace_media (business_id)
  where kind = 'avatar' and status = 'active';

create unique index workplace_media_one_active_cover
  on public.workplace_media (business_id)
  where kind = 'cover' and status = 'active';

create index workplace_media_public_order
  on public.workplace_media (business_id, kind, sort_order, created_at)
  where status = 'active';

alter table public.workplace_media enable row level security;
revoke all on table public.workplace_media from public, anon, authenticated;
```

Create a server membership helper:

```sql
create or replace function public.is_business_operator(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members bm
    where bm.business_id = p_business_id
      and bm.user_id = auth.uid()
      and bm.member_role in ('owner','manager')
  );
$$;

revoke all on function public.is_business_operator(uuid) from public, anon, authenticated;
grant execute on function public.is_business_operator(uuid) to authenticated;
```

Create the bucket:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketplace-media',
  'marketplace-media',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
```

Implement `prepare_workplace_media_upload` so it:

1. requires authenticated Owner/Manager membership;
2. validates `p_kind` and a canonical extension `jpg | png | webp`;
3. locks the `businesses` row;
4. inserts a `pending` media row with server-generated ID and path `workplaces/<businessId>/<kind>/<mediaId>.<ext>`;
5. returns `(media_id uuid, storage_path text)`.

Implement `finalize_workplace_media_upload(p_media_id uuid) returns text[]` so it locks the media + Business row, verifies caller ownership, verifies the Storage object exists, enforces gallery active count `< 6`, captures and deletes any prior active avatar/cover metadata only after the new object exists, then sets the new row `status='active'`. Return the replaced Storage path(s), or an empty array, so the client can remove stale objects after the DB transaction succeeds.

Implement `abort_workplace_media_upload` and `remove_workplace_media` as authenticated membership-checked mutations. `remove_workplace_media` removes metadata; client then removes the returned Storage path. Do not allow these RPCs to alter verification or `marketplace_status`.

Storage INSERT/SELECT/DELETE policies for authenticated writers must join `workplace_media` to the caller membership rather than trusting a path segment alone. Public reads require no object policy because the bucket itself is public-read.

- [ ] **Step 4: Run migration contract tests**

```bash
node --test tests/workplace-identity-foundation.test.ts
```

Expected: PASS.

- [ ] **Step 5: Run full tests and diff validation**

```bash
yarn test
git diff --check
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add tests/workplace-identity-foundation.test.ts supabase/migrations/20260916100000_workplace_identity_foundation.sql
git -c commit.gpgsign=false commit -m "feat: add workplace identity foundation"
```

---

### Task A2: Workplace Domain Types, Public Image Helper, and Map URLs

**Files:**
- Create: `src/domain/workplace.ts`
- Create: `src/lib/marketplaceMedia.ts`
- Create: `src/lib/maps.ts`
- Modify: `src/domain/models.ts`
- Modify: `.env.example`
- Create: `tests/workplace-domain.test.ts`

**Interfaces:**
- Produces `WorkplaceTrustPresentation = 'unverified' | 'pending' | 'verified'`.
- Produces `WorkplaceMedia`, `WorkplaceLocation`, `WorkplaceProfileValues`.
- Produces `getWorkplaceTrustPresentation()`, `validateWorkplaceProfile()`, `getMarketplaceMediaPublicUrl()`, `prepareMarketplaceImage()`, `buildGoogleMapsEmbedUrl()`, `buildGoogleMapsExternalUrl()`.

- [ ] **Step 1: Write domain tests first**

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getWorkplaceTrustPresentation,
  validateWorkplaceProfile,
} from '../src/domain/workplace.ts'
import { buildGoogleMapsExternalUrl } from '../src/lib/maps.ts'

test('public verification language collapses internal states into three trust states', () => {
  assert.equal(getWorkplaceTrustPresentation('verified'), 'verified')
  assert.equal(getWorkplaceTrustPresentation('pending'), 'pending')
  assert.equal(getWorkplaceTrustPresentation('under_review'), 'pending')
  assert.equal(getWorkplaceTrustPresentation('needs_info'), 'pending')
  assert.equal(getWorkplaceTrustPresentation('draft'), 'unverified')
  assert.equal(getWorkplaceTrustPresentation('rejected'), 'unverified')
  assert.equal(getWorkplaceTrustPresentation('revoked'), 'unverified')
})

test('workplace editing keeps media optional and validates coordinate pairs', () => {
  assert.equal(validateWorkplaceProfile({
    name: 'KEM Coffee', category: 'cafe', description: '', address: 'Huế',
    latitude: null, longitude: null, facebookUrl: '', websiteUrl: '',
  }), null)
  assert.equal(validateWorkplaceProfile({
    name: 'KEM Coffee', category: 'cafe', description: '', address: 'Huế',
    latitude: 16.46, longitude: null, facebookUrl: '', websiteUrl: '',
  }), 'WORKPLACE_LOCATION_INCOMPLETE')
})

test('external map URL prefers coordinates and does not require a Google place id', () => {
  assert.equal(
    buildGoogleMapsExternalUrl({ address: '14 Nguyễn Huệ, Huế', latitude: 16.46, longitude: 107.59 }),
    'https://www.google.com/maps/search/?api=1&query=16.46%2C107.59',
  )
})
```

- [ ] **Step 2: Run focused tests and confirm RED**

```bash
node --test tests/workplace-domain.test.ts
```

Expected: FAIL due to missing modules.

- [ ] **Step 3: Implement the domain model**

Add to `src/domain/workplace.ts`:

```ts
import type { BusinessVerificationStatus } from './businessVerification.ts'

export type WorkplaceCategory = 'cafe' | 'restaurant' | 'retail' | 'event' | 'hospitality' | 'other'
export type WorkplaceMarketplaceStatus = 'active' | 'restricted'
export type WorkplaceTrustPresentation = 'unverified' | 'pending' | 'verified'
export type WorkplaceMediaKind = 'avatar' | 'cover' | 'gallery'

export interface WorkplaceMedia {
  id: string
  kind: WorkplaceMediaKind
  storagePath: string
  sortOrder: number
}

export interface WorkplaceLocation {
  address: string
  latitude: number | null
  longitude: number | null
}

export interface WorkplaceProfileValues extends WorkplaceLocation {
  name: string
  category: WorkplaceCategory | ''
  description: string
  facebookUrl: string
  websiteUrl: string
}

export function getWorkplaceTrustPresentation(status: BusinessVerificationStatus | null): WorkplaceTrustPresentation {
  if (status === 'verified') return 'verified'
  if (status === 'pending' || status === 'under_review' || status === 'needs_info') return 'pending'
  return 'unverified'
}

function isOptionalHttpUrl(value: string) {
  if (!value.trim()) return true
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function validateWorkplaceProfile(values: WorkplaceProfileValues): string | null {
  if (!values.name.trim()) return 'WORKPLACE_NAME_REQUIRED'
  if (!values.address.trim()) return 'WORKPLACE_ADDRESS_REQUIRED'
  if ((values.latitude === null) !== (values.longitude === null)) return 'WORKPLACE_LOCATION_INCOMPLETE'
  if (values.latitude !== null && (values.latitude < -90 || values.latitude > 90)) return 'WORKPLACE_LOCATION_INVALID'
  if (values.longitude !== null && (values.longitude < -180 || values.longitude > 180)) return 'WORKPLACE_LOCATION_INVALID'
  if (!isOptionalHttpUrl(values.facebookUrl) || !isOptionalHttpUrl(values.websiteUrl)) return 'WORKPLACE_URL_INVALID'
  return null
}
```

Extend `Business` in `src/domain/models.ts` additively:

```ts
category?: WorkplaceCategory
shortDescription?: string
latitude?: number
longitude?: number
facebookUrl?: string
websiteUrl?: string
marketplaceStatus?: WorkplaceMarketplaceStatus
trustPresentation?: WorkplaceTrustPresentation
avatarPath?: string
coverPath?: string
```

Keep `contactName` and `contactPhone` fields for private operator contexts; public mappers must still set them to empty strings.

- [ ] **Step 4: Implement media and map helpers**

`src/lib/marketplaceMedia.ts` must expose:

```ts
import { getSupabaseClient } from './supabase.ts'

export function getMarketplaceMediaPublicUrl(storagePath?: string | null) {
  if (!storagePath) return null
  return getSupabaseClient().storage.from('marketplace-media').getPublicUrl(storagePath).data.publicUrl
}

export async function prepareMarketplaceImage(file: File, maxSide = 1800): Promise<File> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('MARKETPLACE_IMAGE_TYPE_INVALID')
  if (file.size > 12 * 1024 * 1024) throw new Error('MARKETPLACE_IMAGE_TOO_LARGE')

  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('MARKETPLACE_IMAGE_PROCESS_FAILED')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('MARKETPLACE_IMAGE_PROCESS_FAILED')), 'image/webp', 0.82)
  })
  return new File([blob], `${crypto.randomUUID()}.webp`, { type: 'image/webp' })
}
```

`src/lib/maps.ts`:

```ts
import type { WorkplaceLocation } from '../domain/workplace.ts'

export function buildGoogleMapsExternalUrl(location: WorkplaceLocation) {
  const query = location.latitude !== null && location.longitude !== null
    ? `${location.latitude},${location.longitude}`
    : location.address
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function buildGoogleMapsEmbedUrl(location: WorkplaceLocation, apiKey: string) {
  const query = location.latitude !== null && location.longitude !== null
    ? `${location.latitude},${location.longitude}`
    : location.address
  return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}`
}
```

Add `VITE_GOOGLE_MAPS_API_KEY=` to `.env.example`; never commit a real key. Production uses a browser key restricted by HTTP referrer to the ShiftHuế domains and restricted to only the Google Maps APIs actually used by this plan (Embed + Maps JavaScript). Do not use an unrestricted server key in Vite.

- [ ] **Step 5: Run focused + typecheck**

```bash
node --test tests/workplace-domain.test.ts
yarn typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/domain/workplace.ts src/domain/models.ts src/lib/marketplaceMedia.ts src/lib/maps.ts tests/workplace-domain.test.ts .env.example
git -c commit.gpgsign=false commit -m "feat: add workplace identity domain"
```

---

### Task A3: Narrow Public Workplace and Operator Profile RPCs

**Files:**
- Modify: `supabase/migrations/20260916100000_workplace_identity_foundation.sql`
- Create: `src/data/workplaceData.ts`
- Modify: `src/data/businessData.ts`
- Modify: `src/data/supabaseData.ts`
- Modify: `tests/workplace-identity-foundation.test.ts`
- Create: `tests/workplace-data.test.ts`

**Interfaces:**
- Produces RPC `get_public_workplace(p_business_id uuid)`.
- Produces RPC `get_public_workplace_open_shifts(p_business_id uuid)`.
- Produces RPC `get_business_workplace_profile(p_business_id uuid)`.
- Produces RPC `save_business_workplace_profile(...)`.
- Produces client functions `fetchPublicWorkplace`, `fetchPublicWorkplaceOpenShifts`, `fetchBusinessWorkplaceProfile`, `saveBusinessWorkplaceProfile`.

- [ ] **Step 1: Add failing privacy contract tests**

Assert public RPC declarations explicitly enumerate public fields and source tests reject private names in their return signatures:

```ts
test('public workplace RPC whitelists profile fields and omits operator contacts', () => {
  const section = migration.slice(
    migration.indexOf('create or replace function public.get_public_workplace'),
    migration.indexOf('create or replace function public.get_public_workplace_open_shifts'),
  )
  assert.match(section, /business_name text/)
  assert.match(section, /marketplace_status text/)
  assert.match(section, /avatar_path text/)
  assert.doesNotMatch(section, /contact_name|contact_phone|member_role|decision_note|evidence/)
})
```

- [ ] **Step 2: Run and confirm RED**

```bash
node --test tests/workplace-identity-foundation.test.ts
```

Expected: new tests FAIL because RPCs are absent.

- [ ] **Step 3: Add public read contracts**

`get_public_workplace` returns exactly one active Workplace or zero rows with:

```text
business_id uuid
business_name text
category text
business_description text
business_address text
latitude double precision
longitude double precision
facebook_url text
website_url text
marketplace_status text
business_verified boolean
verification_status text
created_at timestamptz
avatar_path text
cover_path text
gallery jsonb
```

The function must:

- require `b.marketplace_status = 'active'` for anonymous public visibility;
- left join the current verification case for presentation only;
- resolve active avatar/cover with lateral subqueries;
- build gallery from active `workplace_media.kind='gallery'` ordered by `sort_order, created_at`;
- never select contact/member/private verification fields.

`get_public_workplace_open_shifts` returns the existing public Shift shape for that Workplace but **continues to require `b.is_verified = true` during Plan A**. This is deliberate; Plan B removes the gate.

Grant both functions to `anon, authenticated`, revoke raw-table access unchanged.

- [ ] **Step 4: Add authenticated operator read/write contracts**

`get_business_workplace_profile` checks `is_business_operator(p_business_id)` and may return the public profile fields plus media metadata. It must not allow changing `is_verified` or `marketplace_status`.

`save_business_workplace_profile` signature:

```sql
public.save_business_workplace_profile(
  p_business_id uuid,
  p_name text,
  p_category text,
  p_description text,
  p_address text,
  p_latitude double precision,
  p_longitude double precision,
  p_facebook_url text,
  p_website_url text
) returns void
```

Validate required name/address, coordinate pairing/ranges, and optional public links. `facebook_url` / `website_url` must be null/blank or begin with a valid `http://` or `https://` URL; reject other schemes with `WORKPLACE_URL_INVALID` so public profile links can never become `javascript:` or another unsafe scheme. Owner and Manager may edit. Update only approved profile columns and `updated_at`.

- [ ] **Step 5: Implement client mappers**

Create `src/data/workplaceData.ts` with narrow row interfaces and functions. Public mapper must always construct:

```ts
contactName: '',
contactPhone: '',
```

and use `getWorkplaceTrustPresentation()` for the public trust state.

Extend `BusinessMembershipRow` in `src/data/businessData.ts` with optional profile presentation fields returned by an updated `get_my_businesses()` definition inside the same migration. Keep member-role authorization unchanged.

Extend `OpenShiftRow` in `src/data/supabaseData.ts` only with nullable avatar/cover/category fields in this plan. Do **not** remove the existing verified-only SQL predicate yet.

- [ ] **Step 6: Write and run mapper tests**

Tests must prove null legacy rows map cleanly and public Workplace mapping never carries contacts:

```ts
assert.equal(mapped.business.contactName, '')
assert.equal(mapped.business.contactPhone, '')
assert.equal(mapped.business.avatarPath, undefined)
```

Run:

```bash
node --test tests/workplace-data.test.ts tests/workplace-identity-foundation.test.ts
yarn typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260916100000_workplace_identity_foundation.sql src/data/workplaceData.ts src/data/businessData.ts src/data/supabaseData.ts tests/workplace-identity-foundation.test.ts tests/workplace-data.test.ts
git -c commit.gpgsign=false commit -m "feat: add workplace profile data contracts"
```

---

### Task A4: First-Class Workplace Routes

**Files:**
- Modify: `src/domain/navigation.ts`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`

**Interfaces:**
- Produces routes `workplace_profile` and `business_workplace_profile_edit`.
- Produces builders `buildWorkplaceUrl(businessId)` and `buildBusinessWorkplaceProfileEditUrl(businessId, tab)`.

- [ ] **Step 1: Add failing route tests**

```ts
assert.deepEqual(parseAppRoute('/workplaces/b1', ''), { kind: 'workplace_profile', businessId: 'b1' })
assert.equal(buildWorkplaceUrl('b 1'), '/workplaces/b%201')
assert.deepEqual(parseAppRoute('/business/b1/profile', '?tab=upcoming'), {
  kind: 'business_workplace_profile_edit', businessId: 'b1', tab: 'upcoming',
})
assert.equal(getRouteBackFallback({ kind: 'business_workplace_profile_edit', businessId: 'b1', tab: 'past' }), '/business/b1?tab=past')
```

- [ ] **Step 2: Run route tests and confirm RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts
```

- [ ] **Step 3: Implement route/parser/builders**

Add before generic `/business/:businessId` matching:

```ts
const workplaceMatch = path.match(/^\/workplaces\/([^/]+)$/)
if (workplaceMatch) {
  const businessId = decodeSegment(workplaceMatch[1])
  return businessId ? { kind: 'workplace_profile', businessId } : { kind: 'not_found' }
}

const businessProfileEditMatch = path.match(/^\/business\/([^/]+)\/profile$/)
if (businessProfileEditMatch) {
  const businessId = decodeSegment(businessProfileEditMatch[1])
  return businessId
    ? { kind: 'business_workplace_profile_edit', businessId, tab: businessTab() }
    : { kind: 'not_found' }
}
```

Builders:

```ts
export function buildWorkplaceUrl(businessId: string) {
  return `/workplaces/${encoded(businessId)}`
}

export function buildBusinessWorkplaceProfileEditUrl(businessId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}/profile`, 'tab', tab, 'active')
}
```

Update back fallback and active Business topbar logic. Public Workplace route has no protected topbar section.

- [ ] **Step 4: Run route tests**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/navigation.ts tests/navigation.test.ts tests/navigation-integration.test.ts
git -c commit.gpgsign=false commit -m "feat: add workplace profile routes"
```

---

### Task A5: Shared Workplace Visuals and Public Profile Page

**Files:**
- Create: `src/components/MarketplaceImage.tsx`
- Create: `src/components/WorkplaceIdentity.tsx`
- Create: `src/components/WorkplaceMapPreview.tsx`
- Create: `src/components/WorkplaceProfile.tsx`
- Modify: `src/components/ShiftCard.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Create: `tests/workplace-ui.test.ts`
- Modify: `tests/e1-product-polish.test.ts`

**Interfaces:**
- `WorkplaceProfile` consumes `Business`, `WorkplaceMedia[]`, `ShiftFeedItem[]` and navigation callbacks.
- `ShiftCard` gains optional `onOpenWorkplace` callback while preserving `onOpen`.

- [ ] **Step 1: Lock approved UI behavior with failing source tests**

Tests assert:

```ts
assert.match(profileSource, /Ca đang cần người/)
assert.match(profileSource, /Hiện chưa có ca nào đang cần người/)
assert.doesNotMatch(profileSource, /contactPhone|contactName|Số điện thoại|Email/)
assert.match(shiftCardSource, /onOpenWorkplace/)
assert.match(shiftCardSource, /WorkplaceIdentity/)
assert.match(mapSource, /Mở Google Maps/)
assert.match(mapSource, /loading="lazy"/)
```

- [ ] **Step 2: Run and confirm RED**

```bash
node --test tests/workplace-ui.test.ts tests/e1-product-polish.test.ts
```

- [ ] **Step 3: Implement `MarketplaceImage` and `WorkplaceIdentity`**

`MarketplaceImage` accepts `src`, `alt`, `fallbackLabel`, `className`, `loading`. It renders a stable aspect container and falls back to an initial/category visual on missing/error image; do not render a broken `<img>`.

`WorkplaceIdentity` accepts:

```ts
interface WorkplaceIdentityProps {
  business: Business
  avatarUrl?: string | null
  compact?: boolean
  onOpen?: () => void
}
```

It renders name + quiet `Chưa xác minh` / `Đang xác minh` or positive `✓ Đã xác minh`. `unverified` is neutral, not red.

- [ ] **Step 4: Implement accessible map preview**

`WorkplaceMapPreview` renders address text, optional iframe only when `VITE_GOOGLE_MAPS_API_KEY` exists and a usable address/location exists, plus an external anchor with `target="_blank" rel="noreferrer"`.

The iframe is never the only location content:

```tsx
<p>{location.address}</p>
{embedUrl ? <iframe title={`Bản đồ ${name}`} loading="lazy" src={embedUrl} /> : null}
<a href={externalUrl} target="_blank" rel="noreferrer">Mở Google Maps</a>
```

- [ ] **Step 5: Implement `WorkplaceProfile`**

Render:

1. cover/fallback;
2. avatar + name + trust;
3. category/description when present;
4. address + `WorkplaceMapPreview`;
5. Facebook/website only when present;
6. `Ca đang cần người` using existing `ShiftCard`;
7. gallery up to six active images;
8. concise empty inventory state.

Do not render operator contacts.

- [ ] **Step 6: Upgrade `ShiftCard` without making feed image-first**

Use image priority cover/fallback in Plan A (shift-specific image comes in Plan B). Keep pay/time/title hierarchy. Workplace avatar/name area calls `event.stopPropagation()` before `onOpenWorkplace()` so the main card still opens Shift Detail.

- [ ] **Step 7: Wire public route in `App.tsx`**

When route is `workplace_profile`, fetch `get_public_workplace` + open shifts. Anonymous and authenticated users can both view it. A missing/restricted Workplace renders existing global-not-found semantics rather than leaking restriction data.

Preserve public shift-detail auth behavior and current feed analytics.

- [ ] **Step 8: Add responsive styles**

Desktop: cover max-height about 280px, content width consistent with page container, open shifts remain scannable. Mobile: cover shorter, avatar overlaps only modestly, gallery uses compact horizontal/2-column presentation. No glass/gradient overhaul.

- [ ] **Step 9: Run focused and full regression**

```bash
node --test tests/workplace-ui.test.ts tests/e1-product-polish.test.ts tests/navigation.test.ts tests/navigation-integration.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

Expected: all PASS.

- [ ] **Step 10: Commit**

```bash
git add src/components/MarketplaceImage.tsx src/components/WorkplaceIdentity.tsx src/components/WorkplaceMapPreview.tsx src/components/WorkplaceProfile.tsx src/components/ShiftCard.tsx src/App.tsx src/styles.css tests/workplace-ui.test.ts tests/e1-product-polish.test.ts
git -c commit.gpgsign=false commit -m "feat: add public workplace profiles"
```

---

### Task A6: Workplace Profile Editor, Media Upload, and Explicit Location Picker

**Files:**
- Create: `src/components/WorkplaceEditor.tsx`
- Create: `src/components/WorkplaceLocationPicker.tsx`
- Modify: `src/data/workplaceData.ts`
- Modify: `src/lib/maps.ts`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Create: `tests/workplace-editor.test.ts`

**Interfaces:**
- `WorkplaceEditor` consumes operator profile + active media and emits `onSave`, `onUploadMedia`, `onRemoveMedia`.
- `WorkplaceLocationPicker` emits `{ latitude, longitude }` and does not change address text automatically.
- `uploadWorkplaceMedia()` follows prepare → Storage upload → finalize, aborting metadata on upload failure.

- [ ] **Step 1: Write failing source/domain tests**

Lock these behaviors:

```ts
assert.match(editorSource, /Thêm ảnh để người tìm ca dễ nhận biết nơi làm việc hơn/)
assert.match(editorSource, /Chọn vị trí trên bản đồ/)
assert.match(editorSource, /Không bắt buộc/)
assert.doesNotMatch(editorSource, /isVerified|marketplaceStatus/)
assert.match(dataSource, /prepare_workplace_media_upload/)
assert.match(dataSource, /finalize_workplace_media_upload/)
assert.match(dataSource, /abort_workplace_media_upload/)
```

- [ ] **Step 2: Run and confirm RED**

```bash
node --test tests/workplace-editor.test.ts
```

- [ ] **Step 3: Implement media adapter**

`uploadWorkplaceMedia` sequence:

```ts
const prepared = await prepareWorkplaceMediaUpload(businessId, kind, 'webp')
try {
  const file = await prepareMarketplaceImage(rawFile)
  const { error } = await getSupabaseClient().storage
    .from('marketplace-media')
    .upload(prepared.storagePath, file, { contentType: 'image/webp', upsert: false })
  if (error) throw error
  const replacedPaths = await finalizeWorkplaceMediaUpload(prepared.mediaId)
  if (replacedPaths.length > 0) {
    await getSupabaseClient().storage.from('marketplace-media').remove(replacedPaths)
  }
} catch (error) {
  await abortWorkplaceMediaUpload(prepared.mediaId).catch(() => undefined)
  throw error
}
```

`removeWorkplaceMedia` calls the server mutation first to authorize/return path, then removes the Storage object. If object removal fails, surface a retryable media error without changing public/private tables directly.

- [ ] **Step 4: Implement lazy Maps JS loader and pin picker**

Add to `src/lib/maps.ts` a single cached Promise that injects the script only after location picker opens. Use `VITE_GOOGLE_MAPS_API_KEY`; reject with `GOOGLE_MAPS_KEY_MISSING` when absent.

The picker centers on existing coordinates or Huế city center `(16.4637, 107.5909)`, lets the user click the map, moves one marker, and emits numeric coordinates. Address remains an explicit text field; V2 does not silently reverse-geocode or overwrite user-entered address.

This keeps provider lock-in out of stored data and avoids Places/geocoding complexity.

- [ ] **Step 5: Implement editor**

Sections:

- identity: name/category/description;
- media: avatar, cover, gallery with count `x/6`, optional language;
- location: address + map preview + `Chọn vị trí trên bản đồ`;
- links: Facebook/website optional.

No contact phone/name editing in this page. No verification/restriction fields.

- [ ] **Step 6: Wire route/actions in `App.tsx`**

Require session + current Owner/Manager membership for `/business/:id/profile`; otherwise follow existing Business access fallback. After save, refresh `fetchMyBusinesses()` and profile data, then navigate back with `backOr(buildBusinessDashboardUrl(...))`.

- [ ] **Step 7: Run focused/full tests**

```bash
node --test tests/workplace-editor.test.ts tests/workplace-domain.test.ts tests/workplace-data.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 8: Commit**

```bash
git add src/components/WorkplaceEditor.tsx src/components/WorkplaceLocationPicker.tsx src/data/workplaceData.ts src/lib/maps.ts src/App.tsx src/styles.css tests/workplace-editor.test.ts
git -c commit.gpgsign=false commit -m "feat: add workplace profile editing"
```

---

### Task A7: Business Dashboard Identity Header and Verification Repositioning

**Files:**
- Modify: `src/components/BusinessDashboard.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Modify: `tests/business-dashboard-final.test.ts`
- Modify: `tests/e3-business-polish.test.ts`

**Interfaces:**
- Adds `onEditWorkplace` to `BusinessDashboard`.
- Existing `verificationPanel` remains functional but becomes a secondary trust section rather than the primary identity state.

- [ ] **Step 1: Write failing UI regression tests**

Require dashboard source to contain `Chỉnh sửa thông tin`, an image/identity header, and optional profile-completion copy; reject old `Chờ xác minh` as the generic fallback badge because public trust language is now `Chưa xác minh` / `Đang xác minh`.

- [ ] **Step 2: Run focused tests and confirm RED**

```bash
node --test tests/business-dashboard-final.test.ts tests/e3-business-polish.test.ts
```

- [ ] **Step 3: Implement dashboard header**

Render cover/avatar fallback, name, address, trust presentation and `Chỉnh sửa thông tin`. If no avatar/cover exists, show one lightweight prompt:

`Thêm ảnh để người tìm ca dễ nhận biết nơi làm việc hơn.`

Do not block `Tạo ca` in this plan; current capability function still controls publishing based on verification until Plan B.

- [ ] **Step 4: Reframe verification panel copy only**

Use heading `Tăng độ tin cậy` and supporting copy `Xác minh nơi làm việc để người tìm ca biết ShiftHuế đã kiểm tra thông tin này.` Keep the existing verification route and hard gates unchanged.

- [ ] **Step 5: Run full regression**

```bash
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 6: Commit**

```bash
git add src/components/BusinessDashboard.tsx src/App.tsx src/styles.css tests/business-dashboard-final.test.ts tests/e3-business-polish.test.ts
git -c commit.gpgsign=false commit -m "feat: surface workplace identity in business dashboard"
```

---

### Task A8: Minimal Workplace Profile Analytics

**Files:**
- Create: `supabase/migrations/20260916100500_workplace_profile_analytics.sql`
- Create: `tests/workplace-profile-analytics-migration.test.ts`
- Modify: `src/domain/analytics.ts`
- Modify: `tests/analytics.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Adds exactly one new client event: `workplace_profile_viewed`.
- Event is session-level, has no shift ID, phone/email, media path, arbitrary text or Business contact data.
- Acknowledgement acceptance is measured from `worker_workplace_acknowledgements`; verification progress is measured from authoritative verification submissions/events. Do not add duplicate client events for either.

- [ ] **Step 1: Write failing analytics tests**

Migration test must assert the analytics event-name check and `track_analytics_event` whitelist include `workplace_profile_viewed`, and that the event is treated like `public_home_viewed` with `p_shift_id is null`.

Domain test:

```ts
assert.deepEqual(resolveRouteAnalyticsEvent({
  previousKey: null,
  pathname: '/workplaces/b1',
  feedReady: true,
  audience: 'anonymous',
}), {
  nextKey: 'workplace:b1',
  event: { eventName: 'workplace_profile_viewed' },
})
```

- [ ] **Step 2: Run and confirm RED**

```bash
node --test tests/workplace-profile-analytics-migration.test.ts tests/analytics.test.ts
```

- [ ] **Step 3: Create the narrow analytics migration**

Follow the existing `20260915210000_public_home_analytics.sql` pattern:

- drop/recreate `analytics_events_event_name_check` adding `workplace_profile_viewed`;
- replace `track_analytics_event(text,uuid,uuid)` with the same signature and all current allowed events plus `workplace_profile_viewed`;
- classify `workplace_profile_viewed` as a no-shift event so non-null `p_shift_id` is rejected;
- preserve existing grants to `anon, authenticated` and all shape validation.

Do not add `business_id` or any new analytics identity column in V2.

- [ ] **Step 4: Extend route analytics**

Add `workplace_profile_viewed` to `AnalyticsEventName` and `AnalyticsRouteEvent`. Recognize only canonical `/workplaces/<id>` paths and dedupe by `workplace:<id>` activation key. Do not emit from Business editor routes.

- [ ] **Step 5: Wire through existing App analytics effect**

Pass the current pathname into the existing route-activation resolver; no second analytics effect. Ensure leaving a Workplace route clears/replaces the activation key exactly like Shift routes.

- [ ] **Step 6: Run focused/full tests**

```bash
node --test tests/workplace-profile-analytics-migration.test.ts tests/analytics.test.ts
yarn typecheck
yarn test
yarn build
git diff --check
```

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260916100500_workplace_profile_analytics.sql tests/workplace-profile-analytics-migration.test.ts src/domain/analytics.ts tests/analytics.test.ts src/App.tsx
git -c commit.gpgsign=false commit -m "feat: track workplace profile views"
```

---

### Task A9: Plan A Migration, Deployment, and Production Smoke

**Files:**
- No new product files unless smoke reveals a defect.
- Update this plan checklist only if the project convention tracks execution state.

**Interfaces:**
- Production must still be verified-only inventory after this task.

- [ ] **Step 1: Fresh verification**

```bash
yarn typecheck
yarn test
yarn build
git diff --check
supabase db lint --linked
```

Expected: all PASS.

- [ ] **Step 2: Inspect migration delta**

```bash
supabase migration list
```

Expected: exactly the Workplace foundation and Workplace profile analytics migrations are pending for this plan.

- [ ] **Step 3: Apply the migration using the linked Supabase workflow**

Apply in order:

1. `20260916100000_workplace_identity_foundation.sql`
2. `20260916100500_workplace_profile_analytics.sql`

Apply each once. Never rerun public-beta cleanup.

- [ ] **Step 4: Deploy frontend through the existing Vercel/Git workflow**

Confirm production serves the new bundle before smoke.

- [ ] **Step 5: Verify Maps production configuration**

Confirm `VITE_GOOGLE_MAPS_API_KEY` is present in the production frontend environment, is browser/referrer restricted to ShiftHuế domains, and is API-restricted to the approved Maps APIs. Confirm the site remains usable with text address + external Google Maps link if the embed/interactive map fails.

- [ ] **Step 6: Production smoke — anonymous**

Verify:

- `/` still shows only currently eligible verified open inventory;
- an existing Shift Detail still loads;
- `/workplaces/<real-business-id>` loads for active Workplace;
- public page has no contact phone/email/operator identity;
- missing images render placeholders;
- external map action works even if coordinates are not yet set.

- [ ] **Step 7: Production smoke — Business**

Verify with a legitimate operator account:

- dashboard identity header loads;
- profile editor saves optional category/description/links;
- avatar/cover/gallery upload and replacement works;
- gallery cannot exceed six through server contract;
- another Business cannot mutate this Workplace media/profile;
- selecting coordinates does not require a page-wide Maps SDK load before opening picker;
- current verification flow remains reachable;
- an unverified Business is **still unable to publish** at the end of Plan A.

- [ ] **Step 8: Final checkpoint**

Record that Plan A is production-stable before beginning Plan B. If any privacy/media ownership issue exists, stop and fix it before trust-policy work.
