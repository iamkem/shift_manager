# Navigation Consistency Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make ShiftHuế navigation preserve logical source/context across Worker, Business and Admin routes, including Back/Forward, reload, deep links and blocking overlays.

**Architecture:** Keep the current dependency-free router approach, but replace pathname-only local navigation with a typed URL-first navigation domain plus one browser-history hook. Route/query parsing becomes pure and testable; `App.tsx` dispatches from parsed route state while Worker/Business/Admin components receive controlled tabs. Business membership and server guards remain authoritative; URLs carry context only and never grant access.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, browser History API, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-09-13-navigation-consistency-design.md`

## Global Constraints

- Do not add React Router or another routing dependency.
- Meaningful context lives in the URL: Worker job filter/tab, Business workplace/tab, Admin queue/view.
- Tab/filter/workplace changes use `replaceState`; page transitions use `pushState`.
- Route IDs never bypass current membership/RPC/RLS authorization.
- Legacy Business URLs normalize only after authorized context is available.
- Invalid query values fall back to documented defaults without crashing.
- Browser Back closes the active blocking overlay before changing the underlying route.
- Sign out replaces a protected route with `/`.
- Unknown routes render a global not-found state, not shift-specific missing copy.
- Preserve current Vietnamese product copy and current marketplace lifecycle semantics.
- Do not push Git remote unless the user explicitly requests it.

---

## File Structure

### Create
- `src/domain/navigation.ts` — route types, query parsing, URL builders, canonical defaults, section matching and parent fallback helpers.
- `src/hooks/useAppNavigation.ts` — browser `pathname + search` state, `popstate`, `push`, `replace`, `backOr`, app history metadata and overlay-history primitives.
- `tests/navigation.test.ts` — pure route/query/build/fallback/history-state contract tests.
- `tests/navigation-integration.test.ts` — source-level wiring regressions for Worker/Business/Admin/overlay/global-not-found behavior.

### Modify
- `src/App.tsx` — remove `usePathname`, parse canonical routes, route-owned Worker/Business/Admin context, contextual Back actions, legacy Business normalization, global 404, overlay wiring and sign-out replace semantics.
- `src/components/BusinessDashboard.tsx` — make Business tab controlled; keep `showAllShifts` local.
- `src/components/AdminBusinessVerificationList.tsx` — make Admin queue tab controlled.
- `src/components/AdminBusinessVerificationCase.tsx` — make Admin case tab controlled.
- `src/domain/analytics.ts` — recognize both public shift detail and `/my-shifts/:id` as shift detail analytics routes without double-counting the same activation.
- `tests/analytics.test.ts` — lock booked-shift detail analytics behavior.
- `tests/e1-product-polish.test.ts` — update Worker route/tab source assertions after `MyShiftsPage` becomes controlled.
- `tests/business-dashboard-final.test.ts` — replace local-tab assertion with controlled-tab contract.
- `tests/e4-admin-polish.test.ts` — replace local-tab assertions with controlled queue/case contracts.

---

### Task 1 — N0 Navigation domain and browser-history foundation

**Files:**
- Create: `src/domain/navigation.ts`
- Create: `src/hooks/useAppNavigation.ts`
- Create: `tests/navigation.test.ts`
- Create: `tests/navigation-integration.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**

Produces from `src/domain/navigation.ts`:

```ts
export type WorkerJobFilter = 'all' | 'service' | 'kitchen_support' | 'event_setup' | 'event_staff'
export type WorkerMyShiftTab = 'upcoming' | 'active' | 'past'
export type BusinessRouteTab = 'active' | 'upcoming' | 'past'
export type AdminQueueTab = 'actionable' | 'waiting' | 'completed'
export type AdminCaseView = 'profile' | 'checks' | 'history'

export type AppRoute =
  | { kind: 'feed'; job: WorkerJobFilter }
  | { kind: 'feed_shift'; shiftId: string; job: WorkerJobFilter }
  | { kind: 'my_shifts'; tab: WorkerMyShiftTab }
  | { kind: 'my_shift'; shiftId: string; tab: WorkerMyShiftTab }
  | { kind: 'business_entry' }
  | { kind: 'business_dashboard'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_verification'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_shift_new'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_shift'; businessId: string; shiftId: string; tab: BusinessRouteTab }
  | { kind: 'business_shift_edit'; businessId: string; shiftId: string; tab: BusinessRouteTab }
  | { kind: 'legacy_business_verification' }
  | { kind: 'legacy_business_shift_new' }
  | { kind: 'legacy_business_shift'; shiftId: string }
  | { kind: 'legacy_business_shift_edit'; shiftId: string }
  | { kind: 'admin_queue'; tab: AdminQueueTab }
  | { kind: 'admin_case'; caseId: string; queue: AdminQueueTab; view: AdminCaseView }
  | { kind: 'not_found' }

export function parseAppRoute(pathname: string, search: string): AppRoute
export function buildFeedUrl(job?: WorkerJobFilter): string
export function buildFeedShiftUrl(shiftId: string, job?: WorkerJobFilter): string
export function buildMyShiftsUrl(tab?: WorkerMyShiftTab): string
export function buildMyShiftUrl(shiftId: string, tab?: WorkerMyShiftTab): string
export function buildBusinessDashboardUrl(businessId: string, tab?: BusinessRouteTab): string
export function buildBusinessVerificationUrl(businessId: string, tab?: BusinessRouteTab): string
export function buildBusinessShiftNewUrl(businessId: string, tab?: BusinessRouteTab): string
export function buildBusinessShiftUrl(businessId: string, shiftId: string, tab?: BusinessRouteTab): string
export function buildBusinessShiftEditUrl(businessId: string, shiftId: string, tab?: BusinessRouteTab): string
export function buildAdminQueueUrl(tab?: AdminQueueTab): string
export function buildAdminCaseUrl(caseId: string, queue?: AdminQueueTab, view?: AdminCaseView): string
export function getRouteBackFallback(route: AppRoute): string | null
export function getActiveTopbarSection(route: AppRoute): 'my_shifts' | 'business' | 'admin' | null
```

Produces from `src/hooks/useAppNavigation.ts`:

```ts
export interface ShiftHueHistoryMeta {
  appEntry: true
  fromUrl?: string
  overlay?: string
}

export interface ShiftHueHistoryState {
  shiftHue?: ShiftHueHistoryMeta
}

export function getCurrentAppUrl(): string
export function createPushedHistoryState(currentUrl: string): ShiftHueHistoryState
export function shouldUseHistoryBack(state: unknown): boolean

export function useAppNavigation(): {
  pathname: string
  search: string
  url: string
  route: AppRoute
  push: (url: string) => void
  replace: (url: string) => void
  backOr: (fallbackUrl: string) => void
  pushOverlay: (overlay: string) => void
  clearOverlayEntry: (overlay: string) => void
}
```

- [ ] **Step 1: Write failing pure route tests**

Create `tests/navigation.test.ts` with assertions such as:

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAdminCaseUrl,
  buildBusinessShiftEditUrl,
  buildFeedShiftUrl,
  buildMyShiftUrl,
  getActiveTopbarSection,
  getRouteBackFallback,
  parseAppRoute,
} from '../src/domain/navigation.ts'

test('worker my-shift detail preserves its parent tab', () => {
  const route = parseAppRoute('/my-shifts/shift-1', '?tab=past')
  assert.deepEqual(route, { kind: 'my_shift', shiftId: 'shift-1', tab: 'past' })
  assert.equal(getRouteBackFallback(route), '/my-shifts?tab=past')
  assert.equal(getActiveTopbarSection(route), 'my_shifts')
})

test('invalid worker/admin query values resolve to safe defaults', () => {
  assert.deepEqual(parseAppRoute('/my-shifts', '?tab=wat'), { kind: 'my_shifts', tab: 'upcoming' })
  assert.deepEqual(parseAppRoute('/admin/businesses', '?tab=wat'), { kind: 'admin_queue', tab: 'actionable' })
})

test('canonical builders retain only app-owned context', () => {
  assert.equal(buildFeedShiftUrl('s1', 'service'), '/shifts/s1?job=service')
  assert.equal(buildMyShiftUrl('s1', 'past'), '/my-shifts/s1?tab=past')
  assert.equal(buildBusinessShiftEditUrl('b1', 's1', 'upcoming'), '/business/b1/shifts/s1/edit?tab=upcoming')
  assert.equal(buildAdminCaseUrl('c1', 'waiting', 'history'), '/admin/businesses/c1?queue=waiting&view=history')
})

test('unsupported path is global not found', () => {
  assert.deepEqual(parseAppRoute('/something-unknown', ''), { kind: 'not_found' })
})
```

Also cover every route kind, default omission/acceptance, feed `job`, Business `tab`, Admin `queue/view`, URL encoding for IDs and all contextual back fallbacks.

- [ ] **Step 2: Run navigation tests and verify RED**

Run:

```bash
node --test tests/navigation.test.ts
```

Expected: FAIL because `src/domain/navigation.ts` does not exist.

- [ ] **Step 3: Implement the pure navigation domain**

Create `src/domain/navigation.ts` with allowlisted query readers instead of casts. Defaults are:

```ts
const DEFAULT_WORKER_TAB: WorkerMyShiftTab = 'upcoming'
const DEFAULT_BUSINESS_TAB: BusinessRouteTab = 'active'
const DEFAULT_ADMIN_QUEUE: AdminQueueTab = 'actionable'
const DEFAULT_ADMIN_VIEW: AdminCaseView = 'checks'
```

Builders omit default query values only where that does not lose child-parent context; child routes may include the explicit parent tab to make deep-link fallback deterministic.

- [ ] **Step 4: Verify pure navigation tests GREEN**

Run:

```bash
node --test tests/navigation.test.ts
```

Expected: PASS.

- [ ] **Step 5: Write failing history/source integration tests**

Add to `tests/navigation.test.ts`:

```ts
test('pushed app state remembers the exact current URL', () => {
  assert.deepEqual(createPushedHistoryState('/my-shifts?tab=past'), {
    shiftHue: { appEntry: true, fromUrl: '/my-shifts?tab=past' },
  })
})

test('backOr only trusts ShiftHuế pushed history entries', () => {
  assert.equal(shouldUseHistoryBack({ shiftHue: { appEntry: true, fromUrl: '/my-shifts' } }), true)
  assert.equal(shouldUseHistoryBack(null), false)
  assert.equal(shouldUseHistoryBack({ shiftHue: { appEntry: true } }), false)
})
```

Create `tests/navigation-integration.test.ts` and initially assert that `App.tsx` imports `useAppNavigation`, no longer declares `usePathname`, dispatches `route.kind`, and contains global `Không tìm thấy trang` / `Về trang chính` copy.

- [ ] **Step 6: Run focused tests and verify RED**

Run:

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts
```

Expected: FAIL because the hook and App wiring do not exist.

- [ ] **Step 7: Implement `useAppNavigation` and foundation App wiring**

Use `window.location.pathname + window.location.search` as the observable location. `push(url)` writes:

```ts
window.history.pushState(
  { shiftHue: { appEntry: true, fromUrl: currentUrl } },
  '',
  url,
)
```

`replace(url)` preserves only ShiftHuế-owned state needed for the current page and never records a new `fromUrl`. `backOr(fallback)` calls `history.back()` only when `shouldUseHistoryBack(history.state)` is true; otherwise it replaces with the fallback.

Replace `usePathname()` in `App.tsx` with `useAppNavigation()`. At N0 keep existing product routes behaviorally equivalent where possible, but route unsupported patterns to one global not-found state:

```tsx
<main className="page-container empty-state">
  <p className="eyebrow">Không tìm thấy trang</p>
  <h1>Trang này không tồn tại</h1>
  <button className="primary-button" type="button" onClick={() => replace('/')}>Về trang chính</button>
</main>
```

- [ ] **Step 8: Verify N0**

Run:

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts
npm run typecheck
git diff --check
```

Expected: PASS.

- [ ] **Step 9: Commit N0**

```bash
git add src/domain/navigation.ts src/hooks/useAppNavigation.ts src/App.tsx tests/navigation.test.ts tests/navigation-integration.test.ts
git commit --no-gpg-sign -m "feat: add navigation foundation"
```

---

### Task 2 — N1 Worker URL-owned navigation

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/domain/analytics.ts`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/analytics.test.ts`
- Modify: `tests/e1-product-polish.test.ts`

**Interfaces:**
- Consumes: `AppRoute`, Worker URL builders, `push`, `replace`, `backOr` from Task 1.
- Produces: route-owned `ShiftFeed.filter`, `MyShiftsPage.activeTab`, separate booked-shift detail route, correct Worker topbar state.

- [ ] **Step 1: Write failing Worker regression tests**

Add pure assertions:

```ts
test('feed filter detail fallback keeps job filter', () => {
  const route = parseAppRoute('/shifts/s1', '?job=service')
  assert.equal(getRouteBackFallback(route), '/?job=service')
})

test('my-shifts detail and list share my-shifts topbar section', () => {
  assert.equal(getActiveTopbarSection(parseAppRoute('/my-shifts', '?tab=past')), 'my_shifts')
  assert.equal(getActiveTopbarSection(parseAppRoute('/my-shifts/s1', '?tab=past')), 'my_shifts')
})
```

In `tests/navigation-integration.test.ts`, assert:

```ts
assert.match(appSource, /buildMyShiftUrl\(item\.shift\.id,\s*route\.tab\)/)
assert.match(appSource, /backOr\(buildMyShiftsUrl\(route\.tab\)\)/)
assert.match(appSource, /onTabChange/)
assert.doesNotMatch(appSource, /const \[filter, setFilter\] = useState<ShiftFilter>/)
assert.doesNotMatch(appSource, /const \[activeTab, setActiveTab\] = useState<MyShiftGroupKey>/)
```

- [ ] **Step 2: Run focused Worker navigation tests and verify RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/analytics.test.ts tests/e1-product-polish.test.ts
```

Expected: FAIL because Worker state is still local and booked detail still uses `/shifts/:id`.

- [ ] **Step 3: Make Worker feed filter route-owned**

Remove `App` local `filter` state. For `route.kind === 'feed'`, pass `route.job` to `ShiftFeed`. Replace filter changes with:

```ts
onFilterChange={(job) => replace(buildFeedUrl(job))}
```

Open feed detail with:

```ts
push(buildFeedShiftUrl(item.shift.id, route.job))
```

For `feed_shift`, find the selected item from feed (with existing safe booking fallback only if needed for object availability), and use:

```ts
onBack={() => backOr(buildFeedUrl(route.job))}
```

- [ ] **Step 4: Make `Ca của tôi` tab/detail route-owned**

Change `MyShiftsPageProps`:

```ts
activeTab: MyShiftGroupKey
onTabChange: (tab: MyShiftGroupKey) => void
```

Remove local `activeTab` state. List route wiring:

```tsx
<MyShiftsPage
  activeTab={route.tab}
  onTabChange={(tab) => replace(buildMyShiftsUrl(tab))}
  onOpenShift={(item) => push(buildMyShiftUrl(item.shift.id, route.tab))}
/>
```

For `my_shift`, resolve the object from `myBookings` and render `ShiftDetail` with:

```ts
onBack={() => backOr(buildMyShiftsUrl(route.tab))}
```

The detail component may keep the visible label `Danh sách ca`; no copy redesign is required in this navigation pass.

- [ ] **Step 5: Fix Worker topbar and analytics**

Derive topbar active section from `getActiveTopbarSection(route)` so `/my-shifts/:id` keeps `Ca của tôi` active.

Update `resolveRouteAnalyticsEvent` so a resolved shift ID emits `shift_viewed` for either:

```ts
pathname === `/shifts/${shiftId}` || pathname === `/my-shifts/${shiftId}`
```

Add the corresponding test in `tests/analytics.test.ts`.

- [ ] **Step 6: Verify N1**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/analytics.test.ts tests/e1-product-polish.test.ts
npm run typecheck
git diff --check
```

Expected: PASS, including the reported `Ca của tôi → detail → Back` contract.

- [ ] **Step 7: Commit N1**

```bash
git add src/App.tsx src/domain/analytics.ts tests/navigation.test.ts tests/navigation-integration.test.ts tests/analytics.test.ts tests/e1-product-polish.test.ts
git commit --no-gpg-sign -m "feat: preserve worker navigation context"
```

---

### Task 3 — N2 Business canonical routes and route-owned workplace

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/BusinessDashboard.tsx`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/business-dashboard-final.test.ts`
- Modify: `tests/e3-business-polish.test.ts` only if a source assertion references the old prop/local-state shape.

**Interfaces:**
- Consumes: Business `AppRoute` variants/builders from Task 1.
- Produces: canonical Business ID URLs; controlled `activeShiftTab`; route-derived selected membership/capabilities; safe legacy URL normalization.

- [ ] **Step 1: Write failing Business navigation tests**

Add route/fallback assertions:

```ts
test('business child route owns workplace and dashboard parent tab', () => {
  const route = parseAppRoute('/business/b2/shifts/s9/edit', '?tab=upcoming')
  assert.deepEqual(route, {
    kind: 'business_shift_edit',
    businessId: 'b2',
    shiftId: 's9',
    tab: 'upcoming',
  })
  assert.equal(getRouteBackFallback(route), '/business/b2/shifts/s9?tab=upcoming')
})
```

Source assertions must require `BusinessDashboard` props:

```ts
activeShiftTab: BusinessShiftGroupKey
onShiftTabChange: (tab: BusinessShiftGroupKey) => void
```

and forbid `useState<BusinessShiftGroupKey>('active')`.

- [ ] **Step 2: Run focused Business tests and verify RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/business-dashboard-final.test.ts tests/e3-business-polish.test.ts
```

Expected: FAIL because Business navigation is still selected by local `selectedBusinessId` and old legacy paths.

- [ ] **Step 3: Make `BusinessDashboard` tab controlled**

Update props:

```ts
activeShiftTab: BusinessShiftGroupKey
onShiftTabChange: (tab: BusinessShiftGroupKey) => void
```

Remove local primary tab state. Keep `showAllShifts` local. On tab click:

```ts
onShiftTabChange(tab.key)
setShowAllShifts(false)
```

- [ ] **Step 4: Derive the active Business from canonical route**

For canonical Business routes, compute `routeBusinessId` directly from the parsed route and resolve:

```ts
const selectedBusinessMembership = operatorMemberships.find(
  (membership) => membership.business.id === routeBusinessId,
)
```

Do not fall back to another workplace for canonical child routes. If membership loading is complete and the route business is unavailable, render the current safe Business permission/not-found state with an action to `replace('/business')`.

The old `selectedBusinessId` may remain only as same-session preference for normalizing `/business`; it must not override canonical route IDs.

- [ ] **Step 5: Normalize `/business` entry after memberships load**

When `route.kind === 'business_entry'` and operator memberships exist, choose:

1. current same-session `selectedBusinessId` if it is still authorized;
2. otherwise first operator membership.

Then:

```ts
replace(buildBusinessDashboardUrl(targetBusinessId, 'active'))
```

If there are no memberships, keep onboarding at `/business`.

Switching workplace replaces the dashboard URL:

```ts
replace(buildBusinessDashboardUrl(businessId, route.tab))
```

- [ ] **Step 6: Canonicalize Business child transitions**

Dashboard actions:

```ts
push(buildBusinessShiftNewUrl(route.businessId, route.tab))
push(buildBusinessShiftUrl(route.businessId, shiftId, route.tab))
push(buildBusinessVerificationUrl(route.businessId, route.tab))
```

Detail/edit Back chain:

```ts
business_shift_edit -> backOr(buildBusinessShiftUrl(route.businessId, route.shiftId, route.tab))
business_shift -> backOr(buildBusinessDashboardUrl(route.businessId, route.tab))
verification/new -> backOr(buildBusinessDashboardUrl(route.businessId, route.tab))
```

Data refresh functions must use `route.businessId` / selected canonical membership, never a mismatching local workplace ID.

- [ ] **Step 7: Normalize legacy Business URLs safely**

After memberships/shifts are available:

- `/business/verification` and `/business/shifts/new` normalize only when one authorized current/selected workplace can be resolved.
- `/business/shifts/:shiftId` and `/business/shifts/:shiftId/edit` infer the owner only from `businessShifts` already loaded for an authorized workplace or another already-authorized membership fetch path. Do not issue an unrestricted lookup by shift ID.
- If safe ownership cannot be resolved, show a Business fallback with `Quay lại nơi làm việc`; do not guess.

Use `replace`, not `push`, for all legacy normalization.

- [ ] **Step 8: Verify N2**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/business-dashboard-final.test.ts tests/e3-business-polish.test.ts
npm run typecheck
git diff --check
```

Expected: PASS.

- [ ] **Step 9: Commit N2**

```bash
git add src/App.tsx src/components/BusinessDashboard.tsx tests/navigation.test.ts tests/navigation-integration.test.ts tests/business-dashboard-final.test.ts tests/e3-business-polish.test.ts
git commit --no-gpg-sign -m "feat: preserve business navigation context"
```

---

### Task 4 — N3 Admin controlled queue and case view

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/AdminBusinessVerificationList.tsx`
- Modify: `src/components/AdminBusinessVerificationCase.tsx`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`
- Modify: `tests/e4-admin-polish.test.ts`

**Interfaces:**
- Consumes: `admin_queue` / `admin_case` parsed routes and builders.
- Produces: controlled Admin queue tab, controlled case view, preserved parent queue.

- [ ] **Step 1: Write failing Admin navigation tests**

Add:

```ts
test('admin case preserves queue and selected view', () => {
  const route = parseAppRoute('/admin/businesses/case-1', '?queue=waiting&view=history')
  assert.deepEqual(route, {
    kind: 'admin_case',
    caseId: 'case-1',
    queue: 'waiting',
    view: 'history',
  })
  assert.equal(getRouteBackFallback(route), '/admin/businesses?tab=waiting')
})
```

Update E4 source expectations to require controlled props and forbid primary tab `useState` in list/case components.

- [ ] **Step 2: Run focused Admin tests and verify RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/e4-admin-polish.test.ts
```

Expected: FAIL because both Admin tabs are still local state.

- [ ] **Step 3: Control Admin queue tab**

Export/use the route tab type (or a structurally identical imported alias) and update list props:

```ts
activeTab: AdminQueueTab
onTabChange: (tab: AdminQueueTab) => void
```

Remove local `useState`. In `AdminVerificationArea`, for queue route:

```ts
onTabChange={(tab) => replace(buildAdminQueueUrl(tab))}
onOpen={(caseId) => push(buildAdminCaseUrl(caseId, route.tab, 'checks'))}
```

- [ ] **Step 4: Control Admin case view and Back**

Update case props:

```ts
activeTab: AdminCaseView
onTabChange: (tab: AdminCaseView) => void
```

Remove primary case-tab local state; keep decision modal/form state local.

Wire:

```ts
onTabChange={(view) => replace(buildAdminCaseUrl(route.caseId, route.queue, view))}
onBack={() => backOr(buildAdminQueueUrl(route.queue))}
```

- [ ] **Step 5: Verify N3**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts tests/e4-admin-polish.test.ts
npm run typecheck
git diff --check
```

Expected: PASS.

- [ ] **Step 6: Commit N3**

```bash
git add src/App.tsx src/components/AdminBusinessVerificationList.tsx src/components/AdminBusinessVerificationCase.tsx tests/navigation.test.ts tests/navigation-integration.test.ts tests/e4-admin-polish.test.ts
git commit --no-gpg-sign -m "feat: preserve admin navigation context"
```

---

### Task 5 — N4 Blocking overlay history and sign-out semantics

**Files:**
- Modify: `src/hooks/useAppNavigation.ts`
- Modify: `src/App.tsx`
- Modify: `tests/navigation.test.ts`
- Modify: `tests/navigation-integration.test.ts`

**Interfaces:**
- Consumes: history metadata/navigation from Task 1.
- Produces: exactly one active blocking overlay history entry; browser Back closes overlay before route movement; explicit close removes overlay entry; sign out replaces `/`.

- [ ] **Step 1: Write failing overlay-history contract tests**

Extend pure tests with metadata helpers so overlay entries are recognizable without browser mocks:

```ts
test('overlay history state is namespaced and carries no user data', () => {
  assert.deepEqual(createOverlayHistoryState('worker-cancellation'), {
    shiftHue: { appEntry: true, overlay: 'worker-cancellation' },
  })
})

test('overlay state is identified separately from pushed page state', () => {
  assert.equal(getOverlayFromHistoryState({ shiftHue: { appEntry: true, overlay: 'auth' } }), 'auth')
  assert.equal(getOverlayFromHistoryState({ shiftHue: { appEntry: true, fromUrl: '/' } }), null)
})
```

`tests/navigation-integration.test.ts` must assert that sign out uses `replace('/')`, not `push('/')`, and that one centralized overlay history integration exists instead of per-modal `popstate` listeners.

- [ ] **Step 2: Run focused tests and verify RED**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts
```

Expected: FAIL because overlay metadata is not wired.

- [ ] **Step 3: Add overlay metadata helpers/hook behavior**

Add exports:

```ts
export function createOverlayHistoryState(overlay: string): ShiftHueHistoryState
export function getOverlayFromHistoryState(state: unknown): string | null
```

`pushOverlay(overlay)` must push the **same URL** with `{ shiftHue: { appEntry: true, overlay } }` and not store form/user content.

`clearOverlayEntry(overlay)` calls `history.back()` only when the current history state owns that same overlay; otherwise it does not mutate route history.

- [ ] **Step 4: Centralize current overlay identity in `App.tsx`**

Derive one key from existing modal state in render priority order, for example:

```ts
const activeOverlay =
  authOpen ? 'auth'
  : phoneGateAction ? 'phone-verification'
  : bookingItem ? 'booking'
  : attendanceItem ? 'attendance'
  : workerCancellationItem ? 'worker-cancellation'
  : businessCancellationShift ? 'business-cancellation'
  : businessNoShowItem ? 'business-no-show'
  : businessCompletionItem ? 'business-completion'
  : businessCreateOpen ? 'business-create'
  : businessInviteOpen ? 'business-invite'
  : businessTeamAction ? 'business-team-action'
  : trustReviewTarget ? 'review'
  : trustReportTarget ? 'report'
  : null
```

Add one effect/ref that:

- pushes overlay history once when `activeOverlay` changes from null to a value;
- on `popstate`, if the previous top state was that overlay and route URL is unchanged, clears only the corresponding modal state;
- when UI explicitly closes a modal, calls a shared `closeOverlay(overlay, clearState)` that clears state then consumes its current overlay history entry;
- does not create nested overlay stacks. If one gated flow hands off from Auth → Phone → Booking, settle the old overlay entry before opening the next overlay identity.

Do not add individual `popstate` listeners inside modal components.

- [ ] **Step 5: Replace direct modal close callbacks with the shared close path**

Apply to Auth, phone verification, booking, attendance, worker/business cancellation, no-show, completion, Business create/invite/team action, review and report. Preserve existing `isSubmitting` guards.

Successful async submit handlers that currently set modal state to null must also settle the matching overlay entry through the centralized helper so history does not leave a duplicate same-page step.

- [ ] **Step 6: Change sign out to replacement navigation**

After clearing app state:

```ts
replace('/')
```

Never push `/` on sign out.

- [ ] **Step 7: Verify N4**

```bash
node --test tests/navigation.test.ts tests/navigation-integration.test.ts
npm run typecheck
git diff --check
```

Expected: PASS.

- [ ] **Step 8: Commit N4**

```bash
git add src/hooks/useAppNavigation.ts src/App.tsx tests/navigation.test.ts tests/navigation-integration.test.ts
git commit --no-gpg-sign -m "feat: align modal and browser history"
```

---

### Task 6 — N5 Final navigation regression and QA checkpoint

**Files:**
- Modify only if verification reveals a regression in files already touched by Tasks 1–5.
- Keep `docs/superpowers/specs/2026-09-13-navigation-consistency-design.md` unchanged unless implementation intentionally deviates from the approved contract.

**Interfaces:**
- Consumes: all prior navigation slices.
- Produces: release-ready navigation checkpoint before Phase I.

- [ ] **Step 1: Run local QA seed**

```bash
npm run qa:seed
```

Expected: `ShiftHuế UI audit dataset is ready on local Supabase.`

- [ ] **Step 2: Run full automated regression**

```bash
npm test
npm run typecheck
npm run build
git diff --check
```

Expected: all commands exit 0.

- [ ] **Step 3: Inspect final route-contract source**

Run read-only searches confirming:

```text
No function usePathname remains.
No Worker detail Back is hard-coded to navigate('/').
No Business canonical child Back is hard-coded to navigate('/business').
No Admin case Back discards queue context.
Primary Worker/Business/Admin tabs are controlled from route state.
```

- [ ] **Step 4: Manual desktop smoke matrix at 100% zoom**

Verify in the local QA app:

```text
Worker
1. /?job=service → open shift → Back → service-filtered feed.
2. /my-shifts?tab=past → open completed shift → Back → Đã kết thúc.
3. Reload /my-shifts/:id?tab=past → in-page Back → /my-shifts?tab=past.
4. Browser Back/Forward around both detail routes behaves naturally.
5. Ca của tôi stays active on /my-shifts/:id.

Business
6. Open workplace B, choose Sắp tới, open shift, edit, then Back twice → workplace B / Sắp tới.
7. Reload canonical workplace-B detail → remains workplace B.
8. Switch workplace A↔B → browser Back does not step through selector changes.
9. Legacy /business/shifts/:id normalizes only when ownership is safely known.

Admin
10. Chờ bổ sung → open case → Lịch sử → Back → Chờ bổ sung.
11. Reload case with view=history → remains Lịch sử.
12. Browser Back does not step through case-tab changes.

Overlay/global
13. Open Auth or Cancellation modal → browser Back closes modal, route stays put.
14. Close modal with X/Cancel → next browser Back leaves the page only once.
15. Unknown route shows global not-found UI.
16. Sign out from Business/Admin protected route → `/`; browser Back does not restore protected shell.
```

- [ ] **Step 5: Mobile sanity check**

At a narrow viewport, verify topbar active state and all Back buttons remain reachable; no new route query text appears in UI.

- [ ] **Step 6: Fresh final verification after any QA fix**

If manual QA caused any code change, rerun:

```bash
npm run qa:seed
npm test
npm run typecheck
npm run build
git diff --check
```

- [ ] **Step 7: Commit final QA fixes only if needed**

If N5 required changes:

```bash
git add <only navigation QA fix files>
git commit --no-gpg-sign -m "fix: close navigation qa gaps"
```

If no changes were needed, do not create an empty commit.

---

## Self-Review Checklist

- Every canonical route in the approved spec is represented in Task 1 parser/builder tests.
- Worker reported bug is explicitly covered in Task 2.
- Business route workplace is the source of truth on canonical routes; unauthorized IDs never fall back silently.
- Admin queue and case view are controlled URL state.
- Overlay history is centralized and contains only an overlay identifier.
- `push` vs `replace` rules match the spec.
- Global not-found and sign-out replacement are included.
- Analytics recognizes the new booked-shift detail route.
- No backend/RLS/RPC contract is changed.
- Final gate includes seed, full tests, typecheck, build, diff check and manual browser history smoke.
