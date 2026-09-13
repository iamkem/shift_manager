# ShiftHuế Navigation Consistency Design

Date: 2026-09-13
Status: Proposed for implementation

## Problem

ShiftHuế currently stores too much navigation context in local React state instead of the URL. The visible symptom is that a Worker can open a shift from `Ca của tôi`, then press the in-page Back button and be sent to the public shift feed instead of returning to `Ca của tôi`.

The same pattern appears elsewhere:

- Worker shift detail uses the same `/shifts/:id` route whether it was opened from the Huế feed or `Ca của tôi`, so the detail page cannot know its logical parent.
- Worker, Business and Admin tabs are local component state, so opening a detail page, reloading, or deep-linking can reset the tab.
- The selected Business workplace is local state. Reloading a Business child route can fall back to the first workplace instead of the workplace that owns the route.
- Many in-page Back buttons hard-code `/`, `/business`, or `/admin/businesses` rather than preserving the context the user came from.
- Browser Back while a blocking modal is open can navigate the page behind the modal instead of closing the modal first.
- Unknown paths can fall through to shift-specific “not found” UI instead of a global route-not-found state.

The navigation pass must solve these as one consistency problem rather than patching individual Back buttons.

## Goals

1. “Go back” should return the user to the logical source with the same meaningful context.
2. Back/Forward, reload, and direct links should behave consistently.
3. Important navigation context should be represented in the URL.
4. Filter/tab/workplace changes should not pollute browser history.
5. Opening detail/create/edit screens should create normal browser-history entries.
6. Blocking modals should close before browser Back leaves the underlying page.
7. Existing production/QA URLs should be normalized safely instead of abruptly breaking.
8. Keep the current lightweight navigation approach; do not introduce React Router in this pass.

## Non-goals

- Rebuild the app shell or visual navigation.
- Change marketplace permissions or data-access rules.
- Change Worker/Business/Admin lifecycle semantics.
- Add nested routing libraries.
- Make every transient UI state shareable in the URL. Only meaningful navigation context belongs there.

## Core Principle: URL-first Context

Any state that changes where the user expects Back/reload/deep-link to return must be URL-addressable.

Examples:

- Worker feed job filter.
- `Ca của tôi` lifecycle tab.
- Selected Business workplace.
- Business shift-list tab.
- Admin queue tab.
- Admin case detail tab.

Purely transient state remains local, for example form draft fields, loading states, and open accordion sections.

## Canonical Routes

### Worker

Public feed:

- `/`
- `/?job=service`
- `/?job=kitchen_support`
- `/?job=event_setup`
- `/?job=event_staff`

Feed shift detail:

- `/shifts/:shiftId`
- `/shifts/:shiftId?job=service`

The optional `job` query carries the feed filter so the in-page Back action can return to the same filtered feed after reload/deep-link.

My shifts:

- `/my-shifts`
- `/my-shifts?tab=upcoming`
- `/my-shifts?tab=active`
- `/my-shifts?tab=past`

My-shift detail:

- `/my-shifts/:shiftId?tab=upcoming`
- `/my-shifts/:shiftId?tab=active`
- `/my-shifts/:shiftId?tab=past`

The same shift may therefore have two valid Worker detail URLs depending on user intent:

- `/shifts/:id` means “view this from the Huế feed”.
- `/my-shifts/:id` means “view this from my booked shifts”.

This removes the need to infer source from temporary state.

Visible Vietnamese labels remain:

- `upcoming` → `Sắp tới`
- `active` → `Đang làm`
- `past` → `Đã kết thúc`

### Business

Business entry/onboarding:

- `/business`

Canonical workplace dashboard:

- `/business/:businessId`
- `/business/:businessId?tab=active`
- `/business/:businessId?tab=upcoming`
- `/business/:businessId?tab=past`

Verification:

- `/business/:businessId/verification?tab=:dashboardTab`

Create shift:

- `/business/:businessId/shifts/new?tab=:dashboardTab`

Shift/roster detail:

- `/business/:businessId/shifts/:shiftId?tab=:dashboardTab`

Edit shift:

- `/business/:businessId/shifts/:shiftId/edit?tab=:dashboardTab`

The `businessId` in the path is the source of truth for the selected workplace. The `tab` query carries the logical dashboard parent so in-page Back remains stable through reload/deep-link.

`/business` remains a valid entry route:

- If the user has no operator memberships, show onboarding.
- If the user has an operator membership, normalize with `replaceState` to a canonical `/business/:businessId` route.
- If there are multiple workplaces, choose the current valid workplace if already known during the same session; otherwise choose the first allowed workplace and normalize immediately.

Switching workplace uses URL replacement rather than pushing a history entry.

### Admin

Verification queue:

- `/admin/businesses`
- `/admin/businesses?tab=actionable`
- `/admin/businesses?tab=waiting`
- `/admin/businesses?tab=completed`

Verification case:

- `/admin/businesses/:caseId?queue=actionable&view=profile`
- `/admin/businesses/:caseId?queue=actionable&view=checks`
- `/admin/businesses/:caseId?queue=actionable&view=history`

`queue` preserves the parent queue tab. `view` controls the case tab.

Defaults:

- Queue default: `actionable`.
- Case default view: `checks`.

## URL Defaults and Canonicalization

Default values may be omitted from URLs where doing so keeps them clean. Parsing must still resolve the same state.

Examples:

- `/my-shifts` resolves to `upcoming`.
- `/admin/businesses` resolves to `actionable`.
- `/admin/businesses/:id` resolves to `queue=actionable`, `view=checks`.

Invalid query values must never crash or create undefined component state. They resolve to the documented default and are normalized with `replaceState` when useful.

Unknown query parameters that ShiftHuế does not own should not be propagated automatically to child routes.

## Navigation API

Replace the current pathname-only helper with a small first-party navigation layer. No routing dependency is added.

Suggested responsibilities:

- Read `pathname + search` as one location value.
- Listen to `popstate`.
- Build canonical URLs through typed/pure helpers.
- `push(url)` for real page transitions.
- `replace(url)` for context changes/canonicalization.
- `backOr(fallbackUrl)` for in-page Back actions.
- Preserve app-owned history metadata.

### History Metadata

Every app-created history entry should carry a small namespaced state, for example:

```ts
{
  shiftHue: {
    appEntry: true,
    fromUrl: '/my-shifts?tab=past'
  }
}
```

`fromUrl` is written only for pushed page transitions.

`backOr(fallbackUrl)` behavior:

1. If the current entry was pushed by ShiftHuế and has a valid app `fromUrl`, call `history.back()`.
2. Otherwise `replace(fallbackUrl)`.

This prevents an in-page Back button from creating a new history loop while still supporting direct/deep-linked pages with no usable previous app entry.

The fallback is always derived from the canonical route context:

- `/shifts/:id?job=service` → `/?job=service`
- `/my-shifts/:id?tab=past` → `/my-shifts?tab=past`
- `/business/:businessId/shifts/:id?tab=upcoming` → `/business/:businessId?tab=upcoming`
- `/admin/businesses/:id?queue=waiting` → `/admin/businesses?tab=waiting`

## Push vs Replace Rules

Use **push** for transitions the user should revisit with browser Back:

- Feed → shift detail.
- My shifts → booked-shift detail.
- Business dashboard → create/detail/verification.
- Business shift detail → edit.
- Admin queue → case detail.
- Main topbar navigation between Worker/Business/Admin areas.

Use **replace** for changing context on the same logical page:

- Worker job filter.
- Worker `Ca của tôi` tab.
- Business workplace selector.
- Business dashboard tab.
- Admin queue tab.
- Admin case tab.
- Canonicalizing legacy or invalid URLs.

This prevents browser Back from stepping through every tab/filter click.

## Worker Behavior

### Feed → Detail → Back

1. User is on `/?job=service`.
2. Opens a shift → `/shifts/123?job=service` using push.
3. In-page Back uses `backOr('/?job=service')`.
4. Normal case: browser history returns to filtered feed.
5. Deep-link case: fallback replaces detail with filtered feed.

### My Shifts → Detail → Back

1. User is on `/my-shifts?tab=past`.
2. Opens a completed shift → `/my-shifts/123?tab=past` using push.
3. `Ca của tôi` remains active in topbar because route matching treats `/my-shifts/*` as part of that area.
4. In-page Back returns to `/my-shifts?tab=past`.
5. Reloading detail does not lose parent tab.

This directly fixes the reported issue.

## Business Behavior

### Workplace is Route-owned

`selectedBusinessId` must no longer independently decide the route. The route Business ID is the source of truth whenever a canonical Business route is active.

Data loading order for Business child routes:

1. Parse `businessId` from URL.
2. Load memberships.
3. Confirm that the route business belongs to an allowed operator membership.
4. Set/derive capabilities from that membership.
5. Load shifts/team/verification for that route business.

If the route business is not available to the user, show the existing safe unauthorized/not-found state with an action back to the Business entry route. Do not silently switch to another workplace.

### Dashboard Tab Preservation

When opening create/detail/verification from a dashboard tab, carry the tab query into the child URL. All nested Back actions preserve it.

Example:

`/business/b1?tab=upcoming`
→ `/business/b1/shifts/s1?tab=upcoming`
→ `/business/b1/shifts/s1/edit?tab=upcoming`

Back chain:

edit → shift detail → dashboard `upcoming`.

### Legacy Business URLs

The current URLs must remain safe during the transition:

- `/business/verification`
- `/business/shifts/new`
- `/business/shifts/:shiftId`
- `/business/shifts/:shiftId/edit`

When enough context can be resolved safely, normalize them with `replaceState` to canonical business-ID routes.

For legacy shift URLs, infer the owning workplace only from already-authorized Business data. Never bypass server authorization to discover a workplace.

If the owning workplace cannot be resolved safely, show a useful Business fallback rather than guessing.

## Admin Behavior

Admin list and case components become controlled by parsed URL state instead of owning their primary tab state internally.

Queue → case example:

`/admin/businesses?tab=waiting`
→ `/admin/businesses/case-1?queue=waiting&view=checks`

Switching case tab to history replaces the URL:

`/admin/businesses/case-1?queue=waiting&view=history`

In-page Back returns to:

`/admin/businesses?tab=waiting`.

Reloading the case preserves the selected `view` and parent queue.

## Modal History

Blocking overlays should consume browser Back before the page behind them moves.

Target overlays include the existing user-blocking modal flows such as:

- Auth.
- Phone verification.
- Booking confirmation.
- Worker attendance/cancellation.
- Review/report.
- Business completion/no-show/cancellation and comparable blocking actions.

A modal does **not** need a shareable URL. Instead, opening a modal pushes a same-URL history entry with namespaced overlay metadata.

Example:

```ts
{
  shiftHue: {
    appEntry: true,
    overlay: 'worker-cancellation'
  }
}
```

Rules:

- Browser Back while the modal is open closes that modal and keeps the page route unchanged.
- Explicit close (X/Cancel) removes the modal history entry without leaving a duplicate page entry behind.
- Successful submit closes/settles the modal cleanly and leaves the user on the correct underlying route.
- Nested modal stacks are not introduced in this pass; only one blocking overlay should own the top history entry at a time.

Implementation should centralize this behavior rather than hand-roll popstate handling in every modal.

## Topbar Active State

Active section is derived from canonical route prefixes:

- `Ca của tôi` active for `/my-shifts` and `/my-shifts/*`.
- `Nơi làm việc` active for `/business` and `/business/*`.
- `Quản trị` active for `/admin` and `/admin/*`.
- Public shift detail `/shifts/:id` does not incorrectly mark `Ca của tôi` active.

Brand click navigates to `/` with push unless the user is already on the feed.

Sign out replaces the current protected route with `/` so browser Back does not immediately reopen a protected screen shell.

## Not-found Behavior

Route parsing must distinguish:

1. A valid route whose domain object cannot be loaded, e.g. a missing shift.
2. An unsupported route pattern.

Valid missing objects keep contextual copy and contextual fallback actions.

Unsupported paths render one global not-found state with a clear action such as `Về trang chính`.

An arbitrary path must not fall through to `Không tìm thấy ca này`.

## Component Ownership Changes

Primary navigation context becomes controlled by the app route layer:

- `ShiftFeed`: filter value comes from parsed URL; change callback replaces URL.
- `MyShiftsPage`: active lifecycle tab becomes a prop; tab change callback replaces URL.
- `BusinessDashboard`: selected workplace and active shift tab come from route context.
- `AdminBusinessVerificationList`: active queue tab becomes controlled.
- `AdminBusinessVerificationCase`: active detail tab becomes controlled.

Components may keep secondary presentation state locally, such as `showAllShifts`.

## Suggested Code Structure

Keep the implementation small and dependency-free.

Potential files:

- `src/domain/navigation.ts`
  - route/query types
  - parsers
  - URL builders
  - canonical/default helpers
  - parent fallback helpers

- `src/hooks/useAppNavigation.ts` or equivalent local hook
  - current `pathname + search`
  - popstate subscription
  - push/replace/backOr
  - history metadata
  - overlay history integration

- `src/App.tsx`
  - route dispatch based on parsed route
  - data-loading wiring
  - topbar active state
  - legacy normalization

Existing components should receive controlled navigation values rather than reading `window.location` directly.

## Compatibility and Safety

- Do not alter backend RPC authorization or RLS behavior.
- Route IDs are not authorization. Existing membership/server guards remain authoritative.
- Legacy URLs are normalized only after enough authorized context exists.
- Invalid Business IDs never silently select a different workplace on a child route.
- Unknown/invalid query values fall back safely.
- No user-entered data is stored in history state.

## Testing Strategy

### Pure navigation tests

Cover URL parsing/building/canonicalization and parent fallbacks:

- Feed filters.
- Worker my-shift tabs/details.
- Business workplace routes and nested shift routes.
- Admin queue/case tabs.
- Invalid query defaults.
- Unknown route detection.

### Navigation behavior tests

At minimum lock these regressions:

1. `/my-shifts?tab=past` → open shift → in-page Back returns to the same tab.
2. Reload `/my-shifts/:id?tab=past` → in-page Back falls back to `/my-shifts?tab=past`.
3. Feed filter → detail → Back preserves `job`.
4. `Ca của tôi` topbar remains active on `/my-shifts/:id`.
5. Business workplace B remains selected after reload on `/business/B/...`.
6. Business dashboard tab survives detail/edit/back chain.
7. Admin queue tab survives case detail and case-view changes.
8. Tab/filter/workplace changes use replace semantics and do not add Back-stack steps.
9. Browser Back closes an open blocking modal before changing route.
10. Unknown paths render global not-found UI.
11. Sign out replaces protected route with `/`.
12. Existing legacy Business URLs normalize without bypassing permission checks.

### Existing regression suite

After each implementation slice:

- focused navigation tests
- relevant Worker/Business/Admin tests
- typecheck

Before completion:

- local QA seed
- full test suite
- typecheck
- production build
- `git diff --check`
- manual desktop audit at 100% zoom
- browser Back/Forward manual smoke for Worker, Business and Admin

## Implementation Slices

Implementation should be incremental so failures are easy to isolate.

### N0 — Navigation foundation

- Pure route/query parser and builders.
- Pathname + search location hook.
- push/replace/backOr semantics.
- global not-found routing.

No product-flow behavior should change beyond foundation tests.

### N1 — Worker navigation

- Feed filter URL state.
- Separate `/my-shifts/:shiftId` detail route.
- My-shifts tab URL state.
- Correct topbar active state.
- Worker Back/reload/deep-link regression tests.

This slice closes the user-reported bug first.

### N2 — Business navigation

- Canonical Business ID routes.
- Route-owned selected workplace.
- Dashboard tab URL state.
- Detail/edit/create/verification parent context.
- Legacy Business route normalization.

### N3 — Admin navigation

- Queue tab URL state.
- Case detail `view` URL state.
- Parent queue preservation.

### N4 — Overlay/browser-history consistency

- Central modal history behavior.
- Back closes overlay first.
- Sign-out replacement semantics.
- Remaining Back/Forward edge cases.

### N5 — Final navigation QA

- Full automated regression.
- Manual route matrix.
- Reload/deep-link tests.
- Back/Forward tests.
- Mobile navigation sanity check.

## Acceptance Criteria

The navigation pass is complete when:

- The reported `Ca của tôi → shift detail → Back` flow returns to `Ca của tôi`, preserving its tab.
- No Worker/Business/Admin primary tab unexpectedly resets because a child screen was opened or reloaded.
- Reloading a Business child route keeps the route workplace instead of switching silently.
- In-page Back buttons never hard-code an incorrect parent when context is available.
- Browser Back/Forward behaves naturally across all canonical routes.
- Browser Back closes blocking modals first.
- Unknown routes produce a global not-found screen.
- Legacy Business URLs fail safely or normalize to canonical routes.
- The full existing test/build gate remains green.
