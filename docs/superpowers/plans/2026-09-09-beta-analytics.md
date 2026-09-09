# Beta Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add first-party beta funnel analytics for ShiftHuế using three narrow client events plus authoritative booking/shift lifecycle timestamps, with admin-only aggregate RPCs and no dashboard UI.

**Architecture:** A pure analytics domain module owns session rotation and route-event dedupe. A small Supabase client module owns best-effort event writes; `App.tsx` only supplies feed/detail/booking-CTA instrumentation points. Postgres stores the three allowlisted client events, exact `completed_at` / `published_at`, and computes funnel/metric aggregates from authoritative marketplace data.

**Tech Stack:** React 19.2.8, TypeScript 7.0.2, Vite 8.2.2, Supabase Postgres/Auth/RLS/RPC, browser `crypto.randomUUID()` + `localStorage`, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-09-09-beta-analytics-design.md`

## Global Constraints

- No third-party analytics SDK.
- Only `feed_viewed`, `shift_viewed`, and `booking_cta_clicked` client events are accepted.
- No generic metadata payload, email, display name, review text, report details, filter clicks, scroll tracking, or session replay.
- `user_id` is derived only from `auth.uid()` server-side.
- Analytics failures must never block feed/detail navigation, auth flow, booking modal, or booking RPC.
- Browser analytics session rotates after 30 minutes of inactivity.
- Existing booking lifecycle rows remain authoritative for booked/confirmed/check-in/cancellation/no-show/completion metrics.
- Future completions store exact `completed_at`; historical completed beta rows use `checked_out_at` as an approximate backfill where available.
- Future first publication stores exact `published_at`; existing non-draft beta shifts use `created_at` as approximate backfill.
- Raw analytics table access stays revoked from `anon` and `authenticated`.
- Aggregate RPCs are accessible only to authenticated `users.role = 'admin'` callers.
- No `/admin/analytics` UI is built in this slice.
- Do not push Git remote unless the user explicitly requests it.

---

## File Structure

### Create
- `src/domain/analytics.ts` — event names, 30-minute session resolution, route-activation dedupe helper.
- `src/data/analyticsData.ts` — Supabase RPC wrapper, browser session persistence, best-effort fire-and-forget helper.
- `tests/analytics.test.ts` — session rotation and route dedupe behavior.
- `tests/analytics-data.test.ts` — narrow RPC payload and swallowed-failure behavior.
- `supabase/migrations/20260909090000_beta_analytics.sql` — event table, lifecycle timestamps/backfills, lifecycle RPC replacements, event RPC, admin funnel + metric RPCs.

### Modify
- `src/App.tsx` — three instrumentation points only: loaded feed route, loaded shift detail route, booking CTA activation.
- `README.md` — analytics checkpoint, migration list, next slice.

No new UI component is required.

---

### Task 1: Analytics Domain Contract

**Files:**
- Create: `src/domain/analytics.ts`
- Create: `tests/analytics.test.ts`

**Interfaces:**
- Produces:
```ts
export type AnalyticsEventName = 'feed_viewed' | 'shift_viewed' | 'booking_cta_clicked'
export const ANALYTICS_SESSION_TIMEOUT_MS = 30 * 60 * 1000

export interface StoredAnalyticsSession {
  id: string
  lastActivityAt: number
}

export function resolveAnalyticsSession(input: {
  stored: StoredAnalyticsSession | null
  nowMs: number
  createId: () => string
}): StoredAnalyticsSession

export function resolveRouteAnalyticsEvent(input: {
  previousKey: string | null
  pathname: string
  feedReady: boolean
  shiftId?: string
}): {
  nextKey: string | null
  event?: { eventName: 'feed_viewed' | 'shift_viewed'; shiftId?: string }
}
```
- Consumed by Tasks 3–4.

- [ ] **Step 1: Write failing session tests**

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ANALYTICS_SESSION_TIMEOUT_MS,
  resolveAnalyticsSession,
  resolveRouteAnalyticsEvent,
} from '../src/domain/analytics.ts'

test('analytics session is reused inside 30 minutes and activity advances', () => {
  const stored = { id: 'session-a', lastActivityAt: 1_000 }
  const result = resolveAnalyticsSession({
    stored,
    nowMs: 1_000 + ANALYTICS_SESSION_TIMEOUT_MS - 1,
    createId: () => 'session-b',
  })

  assert.equal(result.id, 'session-a')
  assert.equal(result.lastActivityAt, 1_000 + ANALYTICS_SESSION_TIMEOUT_MS - 1)
})

test('analytics session rotates at 30 minutes of inactivity', () => {
  const result = resolveAnalyticsSession({
    stored: { id: 'session-a', lastActivityAt: 1_000 },
    nowMs: 1_000 + ANALYTICS_SESSION_TIMEOUT_MS,
    createId: () => 'session-b',
  })

  assert.equal(result.id, 'session-b')
})
```

- [ ] **Step 2: Write failing route-dedupe tests**

```ts
test('loaded feed emits once until route lifecycle changes', () => {
  const first = resolveRouteAnalyticsEvent({
    previousKey: null,
    pathname: '/',
    feedReady: true,
  })
  assert.deepEqual(first, {
    nextKey: 'feed:feed',
    event: { eventName: 'feed_viewed' },
  })

  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: first.nextKey,
    pathname: '/',
    feedReady: true,
  }), { nextKey: 'feed:feed' })
})

test('loaded shift detail emits once per active shift route', () => {
  const first = resolveRouteAnalyticsEvent({
    previousKey: 'feed:feed',
    pathname: '/shifts/shift-1',
    feedReady: true,
    shiftId: 'shift-1',
  })
  assert.deepEqual(first, {
    nextKey: 'shift:shift-1',
    event: { eventName: 'shift_viewed', shiftId: 'shift-1' },
  })
})

test('leaving tracked routes clears route key so returning records a new activation', () => {
  assert.deepEqual(resolveRouteAnalyticsEvent({
    previousKey: 'shift:shift-1',
    pathname: '/my-shifts',
    feedReady: true,
  }), { nextKey: null })
})
```

- [ ] **Step 3: Run tests and verify RED**

Run:
```bash
npm test -- --test-name-pattern="analytics session|loaded feed|shift detail|route lifecycle"
```
Expected: failure because `src/domain/analytics.ts` does not exist.

- [ ] **Step 4: Implement minimal domain behavior**

Use this concrete implementation shape:
```ts
export type AnalyticsEventName = 'feed_viewed' | 'shift_viewed' | 'booking_cta_clicked'
export const ANALYTICS_SESSION_TIMEOUT_MS = 30 * 60 * 1000

export interface StoredAnalyticsSession {
  id: string
  lastActivityAt: number
}

export function resolveAnalyticsSession({ stored, nowMs, createId }: {
  stored: StoredAnalyticsSession | null
  nowMs: number
  createId: () => string
}): StoredAnalyticsSession {
  const expired = !stored || nowMs - stored.lastActivityAt >= ANALYTICS_SESSION_TIMEOUT_MS
  return {
    id: expired ? createId() : stored.id,
    lastActivityAt: nowMs,
  }
}

export function resolveRouteAnalyticsEvent({ previousKey, pathname, feedReady, shiftId }: {
  previousKey: string | null
  pathname: string
  feedReady: boolean
  shiftId?: string
}) {
  let nextKey: string | null = null
  let event: { eventName: 'feed_viewed' | 'shift_viewed'; shiftId?: string } | undefined

  if (pathname === '/' && feedReady) {
    nextKey = 'feed:feed'
    event = { eventName: 'feed_viewed' }
  } else if (shiftId && pathname === `/shifts/${shiftId}`) {
    nextKey = `shift:${shiftId}`
    event = { eventName: 'shift_viewed', shiftId }
  }

  if (nextKey === previousKey) return { nextKey }
  return event ? { nextKey, event } : { nextKey }
}
```

- [ ] **Step 5: Run targeted and full tests**

```bash
npm test -- --test-name-pattern="analytics session|loaded feed|shift detail|route lifecycle"
npm test
npm run typecheck
```
Expected: all green.

- [ ] **Step 6: Commit**

```bash
git add src/domain/analytics.ts tests/analytics.test.ts
git -c commit.gpgsign=false commit -m "feat: add analytics domain contract"
```

---

### Task 2: Analytics Storage, Lifecycle Timestamps, and Aggregate RPCs

**Files:**
- Create: `supabase/migrations/20260909090000_beta_analytics.sql`

**Interfaces:**
- Produces columns:
  - `shift_bookings.completed_at timestamptz null`
  - `shifts.published_at timestamptz null`
- Produces table:
  - `analytics_events(id, event_name, session_id, user_id, shift_id, occurred_at)`
- Produces RPCs:
```text
track_analytics_event(p_event_name text, p_session_id uuid, p_shift_id uuid default null) returns void
get_beta_funnel(p_since timestamptz, p_until timestamptz)
  returns table(step_name text, actor_count integer)
get_beta_metrics(p_since timestamptz, p_until timestamptz)
  returns table(metric_name text, numerator numeric, denominator numeric, value numeric)
```
- Replaces existing `complete_business_booking(uuid)` and `save_business_shift(...)` without changing their external signatures.

- [ ] **Step 1: Add lifecycle columns and conservative beta backfills**

Migration SQL requirements:
```sql
alter table public.shift_bookings add column completed_at timestamptz;
alter table public.shifts add column published_at timestamptz;

update public.shift_bookings
set completed_at = checked_out_at
where status = 'completed'
  and completed_at is null
  and checked_out_at is not null;

update public.shifts
set published_at = created_at
where status <> 'draft'
  and published_at is null;
```
Do not invent completion timestamps for completed rows with no `checked_out_at`.

- [ ] **Step 2: Replace completion RPC while preserving idempotency**

Keep the current authorization/locking/check-out logic. Change only the completed write:
```sql
update public.shift_bookings
set
  status = 'completed',
  completed_at = coalesce(completed_at, now())
where id = p_booking_id
returning * into v_booking;
```
The existing early return for `status = 'completed'` must remain before worker-profile increment so repeated calls never increment `completed_shifts` or reset `completed_at`.

- [ ] **Step 3: Replace shift save RPC while preserving publication time**

For a newly-created shift, insert `published_at` as:
```sql
case when p_publish then now() else null end
```
For existing shifts, update:
```sql
published_at = case
  when p_publish then coalesce(v_shift.published_at, now())
  else v_shift.published_at
end
```
A previously-published shift never loses or resets its first publication timestamp, even if later editing logic keeps it published/filled.

- [ ] **Step 4: Create narrow raw event table and privileges**

```sql
create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null check (event_name in ('feed_viewed', 'shift_viewed', 'booking_cta_clicked')),
  session_id uuid not null,
  user_id uuid references public.users(id) on delete set null,
  shift_id uuid references public.shifts(id) on delete set null,
  occurred_at timestamptz not null default now()
);

create index analytics_events_name_time_idx
  on public.analytics_events (event_name, occurred_at);
create index analytics_events_user_shift_time_idx
  on public.analytics_events (user_id, shift_id, occurred_at);

alter table public.analytics_events enable row level security;
revoke all on table public.analytics_events from public, anon, authenticated;
```
No direct select/insert policy is added for normal clients.

- [ ] **Step 5: Implement `track_analytics_event()` authorization and shape validation**

Exact rules:
- event must be one of the three allowlisted names;
- `feed_viewed` rejects non-null `p_shift_id` with `ANALYTICS_EVENT_SHAPE_INVALID`;
- `shift_viewed` and `booking_cta_clicked` require non-null `p_shift_id` and a matching existing shift;
- inserted `user_id` is `auth.uid()`; no user argument exists;
- RPC is `security definer`, uses `set search_path = public`, and is executable by `anon, authenticated` only.

Use stable errors:
- `ANALYTICS_EVENT_INVALID`
- `ANALYTICS_EVENT_SHAPE_INVALID`
- `SHIFT_NOT_FOUND`

- [ ] **Step 6: Add one private admin guard helper**

Create a non-client helper such as:
```sql
create or replace function public.require_analytics_admin()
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
    raise exception using errcode = 'P0001', message = 'ANALYTICS_ACCESS_DENIED';
  end if;
end;
$$;
```
Revoke execute from `public, anon, authenticated`; aggregate functions call it internally as definer code.

- [ ] **Step 7: Implement `get_beta_funnel()` with a matched viewed-booking cohort**

Window validation:
```sql
if p_since is null or p_until is null or p_until <= p_since then
  raise exception using errcode = 'P0001', message = 'ANALYTICS_WINDOW_INVALID';
end if;
```

Build these CTEs:
1. `viewed`: distinct authenticated `(user_id, shift_id)` with first `shift_viewed` in `[p_since, p_until)`.
2. `cta_users`: distinct viewed users with `booking_cta_clicked` for the same shift at/after first view and before `p_until`.
3. `matched_bookings`: bookings whose `(worker_id, shift_id)` matches `viewed`, `booked_at >= first_view_at`, and `booked_at < p_until`.

Return these ordered rows:
- `feed_viewed`: distinct authenticated users with feed event in window;
- `shift_viewed`: distinct users in `viewed`;
- `booking_cta_clicked`: distinct users in `cta_users`;
- `booked`: distinct workers in `matched_bookings`;
- `confirmed`: distinct matched workers where `confirmed_at is not null and confirmed_at < p_until`;
- `checked_in`: distinct matched workers where `checked_in_at is not null and checked_in_at < p_until`;
- `completed`: distinct matched workers where `completed_at is not null and completed_at < p_until`.

This matched cohort is required so later funnel actor counts cannot be inflated by unrelated bookings.

- [ ] **Step 8: Implement `get_beta_metrics()` with explicit numerator/denominator semantics**

Validate window and admin access exactly as funnel RPC.

Return 13 rows with these definitions:
- `completed_worker_shifts`: count bookings with `completed_at in [since, until)`; denominator null; value = numerator.
- `published_shifts`: count shifts with `published_at in [since, until)`; denominator null.
- `unique_workers_booked`: distinct `worker_id` for bookings with `booked_at in [since, until)`; denominator null.
- `unique_businesses_published`: distinct `business_id` for first publication in window; denominator null.
- `viewer_to_booking_rate`: numerator = distinct authenticated viewers who later booked the same viewed shift before `p_until`; denominator = distinct authenticated viewers; value = `numerator / denominator`, or 0 when denominator = 0.
- `booking_to_confirmed_rate`: booking cohort = bookings with `booked_at in [since, until)`; numerator has `confirmed_at < p_until`.
- `booking_to_checkin_rate`: same booking cohort; numerator has `checked_in_at < p_until`.
- `booking_to_completed_rate`: same booking cohort; numerator has `completed_at < p_until`.
- `no_show_rate`: denominator = bookings whose shift `starts_at in [since, until)` and status in `('completed','no_show')`; numerator status `no_show`.
- `late_cancellation_rate`: denominator = worker-sourced cancellations with `cancelled_at in [since, until)`; numerator additionally `is_late_cancellation`.
- `slot_fill_rate`: denominator = sum `slots_total` for shifts with `published_at is not null` and `starts_at in [since, until)`; numerator = count non-cancelled bookings on those shifts with status in `('booked','confirmed','checked_in','completed','no_show')`.
- `repeat_worker_rate`: denominator = workers with >=1 booking whose `booked_at` is in window; numerator = those with >=2 bookings in window.
- `repeat_business_rate`: denominator = businesses with >=1 shift whose `published_at` is in window; numerator = those with >=2 first-published shifts in window.

Every rate row returns both counts plus a decimal `value`; use `case when denominator = 0 then 0 else numerator / denominator end` with numeric casts to avoid integer division.

- [ ] **Step 9: Lock down function grants**

```sql
revoke all on function public.track_analytics_event(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.track_analytics_event(text, uuid, uuid) to anon, authenticated;

revoke all on function public.get_beta_funnel(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.get_beta_metrics(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.get_beta_funnel(timestamptz, timestamptz) to authenticated;
grant execute on function public.get_beta_metrics(timestamptz, timestamptz) to authenticated;
```
The aggregate RPCs still enforce `users.role = 'admin'` internally.

- [ ] **Step 10: Verify migration is the only pending remote change**

```bash
supabase db push --linked --dry-run
```
Expected: only `20260909090000_beta_analytics.sql` pending.

- [ ] **Step 11: Run schema lint before remote push**

```bash
supabase db lint --linked --schema public --level error --fail-on error
```
Expected: existing remote schema remains clean. The new migration is still pending, so SQL syntax is additionally reviewed before push and then linted again after application in Task 5.

- [ ] **Step 12: Commit migration**

```bash
git add supabase/migrations/20260909090000_beta_analytics.sql
git -c commit.gpgsign=false commit -m "feat: add beta analytics storage"
```

---

### Task 3: Analytics Client and Best-Effort Writes

**Files:**
- Create: `src/data/analyticsData.ts`
- Create: `tests/analytics-data.test.ts`

**Interfaces:**
- Consumes Task 1 event/session types and Task 2 `track_analytics_event()` RPC.
- Produces:
```ts
export function buildAnalyticsRpcArgs(input: {
  eventName: AnalyticsEventName
  sessionId: string
  shiftId?: string
}): {
  p_event_name: AnalyticsEventName
  p_session_id: string
  p_shift_id: string | null
}

export function getAnalyticsSessionId(): string

export async function runAnalyticsBestEffort(task: () => Promise<unknown>): Promise<void>

export function trackAnalyticsEventBestEffort(input: {
  eventName: AnalyticsEventName
  shiftId?: string
}): void
```

- [ ] **Step 1: Write failing payload tests**

```ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAnalyticsRpcArgs,
  runAnalyticsBestEffort,
} from '../src/data/analyticsData.ts'

test('analytics RPC payload contains no caller supplied user identity', () => {
  assert.deepEqual(buildAnalyticsRpcArgs({
    eventName: 'shift_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
    shiftId: '22222222-2222-4222-8222-222222222222',
  }), {
    p_event_name: 'shift_viewed',
    p_session_id: '11111111-1111-4111-8111-111111111111',
    p_shift_id: '22222222-2222-4222-8222-222222222222',
  })
})

test('feed analytics payload sends null shift id', () => {
  assert.equal(buildAnalyticsRpcArgs({
    eventName: 'feed_viewed',
    sessionId: '11111111-1111-4111-8111-111111111111',
  }).p_shift_id, null)
})
```

- [ ] **Step 2: Write failing best-effort test**

```ts
test('analytics failure is swallowed', async () => {
  await assert.doesNotReject(() => runAnalyticsBestEffort(async () => {
    throw new Error('analytics offline')
  }))
})
```

- [ ] **Step 3: Run and verify RED**

```bash
npm test -- --test-name-pattern="analytics RPC payload|feed analytics|analytics failure"
```
Expected: missing module/functions.

- [ ] **Step 4: Implement local session persistence**

Use one localStorage key, e.g. `shifthue.analytics.session.v1`, containing only:
```json
{"id":"<uuid>","lastActivityAt":1234567890}
```
`getAnalyticsSessionId()` must:
- parse invalid/missing storage as null;
- call `resolveAnalyticsSession()` with `Date.now()` and `crypto.randomUUID`;
- write the resolved session back;
- return only the id.

If localStorage is unavailable/corrupt, fall back to a fresh in-memory UUID for the event rather than throwing into product behavior.

- [ ] **Step 5: Implement RPC wrapper as true best-effort**

`trackAnalyticsEventBestEffort()` should start an async task without awaiting it from UI handlers:
```ts
void runAnalyticsBestEffort(async () => {
  const sessionId = getAnalyticsSessionId()
  const { error } = await getSupabaseClient().rpc(
    'track_analytics_event',
    buildAnalyticsRpcArgs({ ...input, sessionId }),
  )
  if (error) throw new Error(error.message)
})
```
Do not produce user-facing copy or rethrow.

- [ ] **Step 6: Run targeted/full tests and typecheck**

```bash
npm test -- --test-name-pattern="analytics RPC payload|feed analytics|analytics failure"
npm test
npm run typecheck
```
Expected: all green.

- [ ] **Step 7: Commit**

```bash
git add src/data/analyticsData.ts tests/analytics-data.test.ts
git -c commit.gpgsign=false commit -m "feat: add analytics event client"
```

---

### Task 4: Feed, Detail, and Booking CTA Instrumentation

**Files:**
- Modify: `src/domain/analytics.ts`
- Modify: `src/App.tsx`
- Test: `tests/analytics.test.ts`

**Interfaces:**
- Consumes `resolveRouteAnalyticsEvent()` and `trackAnalyticsEventBestEffort()`.
- Produces `getBookingCtaAnalyticsEvent(shiftId)` so booking instrumentation is pure and tested before wiring.
- Adds no new user-facing UI or state.

- [ ] **Step 1: Write the failing booking-CTA contract test**

Extend `tests/analytics.test.ts`:
```ts
import { getBookingCtaAnalyticsEvent } from '../src/domain/analytics.ts'

test('booking CTA analytics contains only event name and shift id', () => {
  assert.deepEqual(getBookingCtaAnalyticsEvent('shift-1'), {
    eventName: 'booking_cta_clicked',
    shiftId: 'shift-1',
  })
})
```

- [ ] **Step 2: Run RED, then add the minimal helper**

Run:
```bash
npm test -- --test-name-pattern="booking CTA analytics"
```
Expected: missing export/function. Then implement:
```ts
export function getBookingCtaAnalyticsEvent(shiftId: string) {
  return { eventName: 'booking_cta_clicked' as const, shiftId }
}
```
Rerun targeted test and require PASS.

- [ ] **Step 3: Add one route-tracking ref/effect in `App.tsx`**

Import `useRef`, `resolveRouteAnalyticsEvent`, `getBookingCtaAnalyticsEvent`, and `trackAnalyticsEventBestEffort`.

Add:
```ts
const analyticsRouteKeyRef = useRef<string | null>(null)

useEffect(() => {
  const resolved = resolveRouteAnalyticsEvent({
    previousKey: analyticsRouteKeyRef.current,
    pathname,
    feedReady: !feedLoading && !feedError,
    shiftId: selectedItem?.shift.id,
  })

  analyticsRouteKeyRef.current = resolved.nextKey
  if (resolved.event) trackAnalyticsEventBestEffort(resolved.event)
}, [pathname, feedLoading, feedError, selectedItem?.shift.id])
```
Place the effect after `selectedItem` can be resolved. Filter changes do not change route key, so they must not emit another feed event.

- [ ] **Step 4: Instrument booking CTA before any auth/modal branching**

At the start of `handleBookRequest(item)` after clearing booking error:
```ts
trackAnalyticsEventBestEffort(getBookingCtaAnalyticsEvent(item.shift.id))
```
Then keep the current auth/pending/modal behavior unchanged. Never await analytics.

- [ ] **Step 5: Verify there are exactly three client event call sites**

Run:
```bash
grep -R "trackAnalyticsEventBestEffort(" -n src
```
Expected: exactly 3 matches — the helper definition plus the route effect call and booking CTA call. There must be no booking-success, attendance, completion, cancellation, review, or report tracking.

- [ ] **Step 6: Run full quality checks**

```bash
npm test
npm run typecheck
npm run build
```
Expected: green with no user-visible behavior regression.

- [ ] **Step 7: Commit**

```bash
git add src/domain/analytics.ts src/App.tsx tests/analytics.test.ts
git -c commit.gpgsign=false commit -m "feat: instrument beta analytics funnel"
```

---

### Task 5: Remote Migration, Aggregate Smoke Checks, Documentation, and Final Verification

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes Tasks 1–4.

- [ ] **Step 1: Apply analytics migration to linked Supabase**

```bash
supabase db push --linked
```
Expected: applies only `20260909090000_beta_analytics.sql`.

- [ ] **Step 2: Verify remote migration and schema**

```bash
supabase db push --linked --dry-run
supabase db lint --linked --schema public --level error --fail-on error
supabase migration list --linked
```
Expected: remote up to date, no schema errors, local/remote versions aligned through `20260909090000`.

- [ ] **Step 3: Smoke-check event authorization without exposing raw data**

Use the running app/manual browser flow rather than direct table reads from a normal client:
1. Open feed once.
2. Open one shift detail.
3. Activate booking CTA.
4. Confirm feed/detail/booking behavior remains normal even if analytics request is intentionally interrupted in devtools/network.

For DB contract checks, use authenticated admin-capable SQL/RPC tooling only; verify an invalid event name raises `ANALYTICS_EVENT_INVALID` and a feed event with shift id raises `ANALYTICS_EVENT_SHAPE_INVALID`.

- [ ] **Step 4: Smoke-check aggregate zero-safety and normal window**

Call `get_beta_funnel()` and `get_beta_metrics()` as an admin for:
- a future empty window → all count/rate values should return 0 without divide-by-zero;
- a recent beta window → RPCs return the stable step/metric names defined in the spec.

Verify a normal authenticated non-admin receives `ANALYTICS_ACCESS_DENIED`.

- [ ] **Step 5: Update README checkpoint**

Change current slice to **Beta Analytics → Funnel Instrumentation** and document:
- three first-party client events;
- `completed_at` / `published_at` authoritative timestamps;
- admin-only funnel + beta metrics RPCs;
- no third-party SDK and no analytics dashboard yet;
- migration `20260909090000_beta_analytics.sql`.

Recommended next slice becomes proper Business onboarding/invite unless beta evidence indicates another operational blocker is more urgent.

- [ ] **Step 6: Run exact-final-tree verification**

```bash
npm test
npm run typecheck
npm run build
git diff --check
supabase db push --linked --dry-run
supabase db lint --linked --schema public --level error --fail-on error
git status --short
```
Expected:
- all tests pass;
- typecheck/build exit 0;
- no whitespace errors;
- remote up to date;
- DB lint reports no schema errors.

- [ ] **Step 7: Run staged secret guard**

Stage intended files, then inspect names/diff for `.env`, actual Supabase keys/JWTs/service-role tokens, credentials, or other secrets. README placeholders such as `VITE_SUPABASE_ANON_KEY=...` are allowed; real values are not.

- [ ] **Step 8: Commit checkpoint documentation**

```bash
git add README.md
git -c commit.gpgsign=false commit -m "docs: update beta analytics checkpoint"
```

Do not push Git remote unless explicitly requested.
